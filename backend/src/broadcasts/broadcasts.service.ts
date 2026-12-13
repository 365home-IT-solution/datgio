import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { schedulersEnabled } from "../common/schedulers.js";
import { normalizePhone } from "../auth/credentials.js";
import { bookingScope } from "../access/court-scope.js";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../common/values.js";

const MAX_PHONES = 500;
const BATCH = 500;
/** Chu kỳ gửi các thông báo đã đến giờ hẹn: mỗi phút */
const INTERVAL_MS = 60_000;

export const broadcastBody = z
  .object({
    title: z.string().trim().min(1, "Nhập tiêu đề.").max(255, "Tiêu đề tối đa 255 ký tự."),
    body: z.string().trim().min(1, "Nhập nội dung.").max(1000, "Nội dung tối đa 1000 ký tự."),
    audience: z.enum(["all", "phones"]),
    /** Số điện thoại người nhận khi `audience = phones` (chuẩn hoá và bỏ trùng ở backend) */
    phones: z.array(z.string().trim().max(20)).max(MAX_PHONES).nullish(),
    /** Bỏ trống = gửi ngay; phải ở tương lai */
    scheduledAt: z.iso.datetime({ offset: true }).nullish(),
  })
  .refine((value) => value.audience === "all" || (value.phones?.length ?? 0) > 0, {
    path: ["phones"],
    message: "Nhập ít nhất một số điện thoại người nhận.",
  });

/** Gửi thông báo cho khách của các đơn đặt sân đã chọn (theo số điện thoại người đặt trên đơn) */
export const bookingBroadcastBody = z.object({
  bookingIds: z.array(z.number().int().positive()).min(1, "Chọn ít nhất một đơn.").max(200),
  title: z.string().trim().min(1, "Nhập tiêu đề.").max(255, "Tiêu đề tối đa 255 ký tự."),
  body: z.string().trim().min(1, "Nhập nội dung.").max(1000, "Nội dung tối đa 1000 ký tự."),
  scheduledAt: z.iso.datetime({ offset: true }).nullish(),
});

export const broadcastsQuery = zPage.extend({
  status: z.enum(["scheduled", "sent", "cancelled"]).optional(),
});

type Row = Prisma.court_broadcastsGetPayload<object>;

const toDto = (row: Row) => ({
  id: Number(row.id),
  title: row.title,
  body: row.body,
  audience: row.audience as "all" | "phones",
  phones: Array.isArray(row.phones) ? (row.phones as string[]) : [],
  scheduledAt: row.scheduled_at?.toISOString() ?? null,
  sentAt: row.sent_at?.toISOString() ?? null,
  status: row.status as "scheduled" | "sent" | "cancelled",
  sentCount: row.sent_count,
  missingCount: row.missing_count,
  createdAt: row.created_at.toISOString(),
});

/**
 * Thông báo gửi hàng loạt của admin (như `NotificationFcm` của 365sport): gửi ngay hoặc hẹn giờ cho mọi khách đang hoạt động
 * hoặc theo danh sách số điện thoại. Mỗi người nhận một dòng trong hộp thư trong ứng dụng; số điện thoại không thuộc khách
 * nào được đếm riêng. Việc gửi chỉ chạy khi giành được dòng còn `scheduled`, nên nhiều tiến trình cùng quét không gửi trùng.
 */
@Injectable()
export class BroadcastsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BroadcastsService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (!schedulersEnabled()) {
      this.logger.log("Thông báo hẹn giờ: tắt (RUN_SCHEDULERS=false)");
      return;
    }
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const sent = await this.sendDue();
      if (sent > 0) this.logger.log(`Thông báo hàng loạt: đã gửi ${sent} thông báo đến giờ hẹn`);
    } catch (error) {
      this.logger.error(
        "Gửi thông báo hẹn giờ lỗi",
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  async list(query: z.infer<typeof broadcastsQuery>) {
    const where = query.status ? { status: query.status } : {};
    const [rows, total] = await Promise.all([
      this.prisma.court_broadcasts.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_broadcasts.count({ where }),
    ]);
    return { items: rows.map(toDto), total, page: query.page, limit: query.limit };
  }

  async get(id: number) {
    const row = await this.prisma.court_broadcasts.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "broadcast_not_found", "Không tìm thấy thông báo.");
    return toDto(row);
  }

  /**
   * Thông báo theo đơn hàng (như gửi thông báo cho khách của các đơn đã chọn ở 365sport): lấy số điện thoại người đặt của
   * các đơn trong phạm vi nhân viên được xem, bỏ trùng rồi gửi như thông báo theo danh sách số điện thoại.
   */
  async createForBookings(
    user: AuthUser,
    input: z.infer<typeof bookingBroadcastBody>,
    now = new Date(),
  ) {
    const rows = await this.prisma.court_bookings.findMany({
      where: { id: { in: input.bookingIds.map(BigInt) }, ...bookingScope() },
      select: { buyer_phone: true },
    });
    if (rows.length === 0) throw apiError(404, "bookings_not_found", "Không tìm thấy đơn đã chọn.");
    const phones = [
      ...new Set(rows.flatMap((row) => (row.buyer_phone ? [normalizePhone(row.buyer_phone)] : []))),
    ].filter((phone): phone is string => Boolean(phone));
    if (phones.length === 0) {
      throw apiError(422, "no_phone", "Các đơn đã chọn không có số điện thoại người đặt.");
    }
    return this.create(
      user,
      {
        title: input.title,
        body: input.body,
        audience: "phones",
        phones,
        scheduledAt: input.scheduledAt,
      },
      now,
    );
  }

  async create(user: AuthUser, body: z.infer<typeof broadcastBody>, now = new Date()) {
    const scheduled = body.scheduledAt ? new Date(body.scheduledAt) : null;
    if (scheduled && scheduled.getTime() <= now.getTime()) {
      throw apiError(422, "broadcast_past", "Giờ hẹn gửi phải ở tương lai.");
    }
    let phones: string[] | null = null;
    if (body.audience === "phones") {
      const valid = new Set<string>();
      for (const input of body.phones ?? []) {
        const phone = normalizePhone(input);
        if (!phone) {
          throw apiError(422, "broadcast_bad_phone", `Số điện thoại không hợp lệ: ${input}`);
        }
        valid.add(phone);
      }
      phones = [...valid];
    }
    const row = await this.prisma.court_broadcasts.create({
      data: {
        title: body.title,
        body: body.body,
        audience: body.audience,
        phones: phones ?? undefined,
        scheduled_at: scheduled,
        created_by: user.id,
      },
    });
    // Không hẹn giờ thì gửi ngay trong cùng yêu cầu
    return scheduled ? toDto(row) : this.deliver(row.id, now);
  }

  /** Huỷ thông báo đã hẹn giờ mà chưa gửi */
  async cancel(id: number) {
    const done = await this.prisma.court_broadcasts.updateMany({
      where: { id: BigInt(id), status: "scheduled" },
      data: { status: "cancelled", updated_at: new Date() },
    });
    if (done.count === 0) {
      const exists = await this.prisma.court_broadcasts.count({ where: { id: BigInt(id) } });
      if (!exists) throw apiError(404, "broadcast_not_found", "Không tìm thấy thông báo.");
      throw apiError(422, "broadcast_not_cancellable", "Chỉ huỷ được thông báo đang chờ gửi.");
    }
    return this.get(id);
  }

  /** Gửi mọi thông báo đã đến giờ hẹn; trả về số thông báo đã gửi */
  async sendDue(now = new Date()) {
    const due = await this.prisma.court_broadcasts.findMany({
      where: { status: "scheduled", scheduled_at: { lte: now } },
      select: { id: true },
      take: 20,
    });
    let sent = 0;
    for (const { id } of due) {
      const row = await this.deliver(id, now).catch(() => null);
      if (row) sent++;
    }
    return sent;
  }

  /** Giành quyền gửi (chuyển `scheduled` sang `sent`) rồi ghi thông báo cho từng người nhận theo lô */
  private async deliver(id: bigint, now: Date) {
    const claimed = await this.prisma.court_broadcasts.updateMany({
      where: { id, status: "scheduled" },
      data: { status: "sent", sent_at: now, updated_at: now },
    });
    const row = await this.prisma.court_broadcasts.findUniqueOrThrow({ where: { id } });
    if (claimed.count === 0) return toDto(row);

    const phones = Array.isArray(row.phones) ? (row.phones as string[]) : [];
    const where: Prisma.customersWhereInput = {
      status: "active",
      deleted_at: null,
      ...(row.audience === "phones" && { phone: { in: phones } }),
    };
    let sent = 0;
    let cursor: string | undefined;
    for (;;) {
      const customers = await this.prisma.customers.findMany({
        where,
        select: { id: true, phone: true },
        orderBy: { id: "asc" },
        take: BATCH,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      });
      if (customers.length === 0) break;
      const created = await this.prisma.court_booking_notifications.createMany({
        data: customers.map((customer) => ({
          broadcast_id: row.id,
          customer_id: customer.id,
          buyer_phone: customer.phone,
          kind: "broadcast",
          title: row.title,
          body: row.body,
        })),
      });
      sent += created.count;
      cursor = customers[customers.length - 1]?.id;
      if (customers.length < BATCH) break;
    }
    const missing = row.audience === "phones" ? Math.max(0, phones.length - sent) : 0;
    const done = await this.prisma.court_broadcasts.update({
      where: { id },
      data: { sent_count: sent, missing_count: missing, updated_at: new Date() },
    });
    return toDto(done);
  }
}

export const broadcastIdParam = zId;
