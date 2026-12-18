import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";

const USER_MODEL = "App\\Models\\User";

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const dmy = (date: Date) => {
  const [y, m, d] = date.toISOString().slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};
/** Giờ Việt Nam dạng `HH:mm dd/mm` */
const hm = (date: Date) => {
  const local = new Date(date.getTime() + 7 * 3600_000);
  const iso = local.toISOString();
  return `${iso.slice(11, 16)} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
};
const money = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

export type NotifyLevel = "info" | "success" | "warning" | "danger";

/**
 * Thông báo trong ứng dụng cho ba nhóm người nhận (như `OrderObserver` và `notifySuperAdmins` của 365sport):
 * khách (bảng `court_booking_notifications`, mỗi đơn mỗi loại một lần), chủ đối tác và nhân viên của đối tác, và các
 * quản trị toàn quyền (bảng `notifications` kiểu Laravel, người dùng xem ở chuông thông báo). Lỗi gửi thông báo không bao
 * giờ làm hỏng nghiệp vụ gốc, nên mọi hàm đều nuốt lỗi và chỉ ghi cảnh báo.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Thông báo cho khách của một đơn (khách đăng nhập hoặc khách vãng lai theo số điện thoại); mỗi đơn mỗi loại một lần */
  async toBooking(bookingId: bigint | number, kind: string, title: string, body: string) {
    try {
      const booking = await this.prisma.court_bookings.findUnique({
        where: { id: BigInt(bookingId) },
        select: { id: true, customer_id: true, buyer_phone: true },
      });
      if (!booking?.buyer_phone) return;
      await this.prisma.court_booking_notifications.create({
        data: {
          booking_id: booking.id,
          customer_id: booking.customer_id,
          buyer_phone: booking.buyer_phone.slice(0, 20),
          kind,
          title,
          body,
        },
      });
    } catch (error) {
      // Trùng (đơn, loại) là bình thường: đã báo rồi
      if ((error as { code?: string }).code !== "P2002") {
        this.logger.warn(`Không ghi được thông báo cho khách: ${String(error)}`);
      }
    }
  }

  /**
   * Thông báo cho một khách đã đăng nhập không gắn với đơn nào (vd phản hồi đánh giá): không dùng ràng buộc (đơn, loại)
   * nên một khách nhận được nhiều thông báo cùng loại.
   */
  async toCustomer(customerId: string, kind: string, title: string, body: string) {
    try {
      const customer = await this.prisma.customers.findUnique({
        where: { id: customerId },
        select: { id: true, phone: true },
      });
      if (!customer) return;
      await this.prisma.court_booking_notifications.create({
        data: {
          customer_id: customer.id,
          buyer_phone: customer.phone.slice(0, 20),
          kind,
          title,
          body,
        },
      });
    } catch (error) {
      this.logger.warn(`Không ghi được thông báo cho khách: ${String(error)}`);
    }
  }

  /** Chủ sân trả lời đánh giá: báo khách đã viết đánh giá, kèm 120 ký tự đầu của phản hồi (như `RatingAdminController` của 365sport) */
  async ratingReplied(ratingId: bigint | number) {
    try {
      const rating = await this.prisma.court_ratings.findUnique({
        where: { id: BigInt(ratingId) },
        select: { customer_id: true, reply: true, courts: { select: { name: true } } },
      });
      if (!rating?.reply) return;
      await this.toCustomer(
        rating.customer_id,
        "rating_replied",
        "Chủ sân đã trả lời đánh giá của bạn",
        `${rating.courts?.name ? `${rating.courts.name}: ` : ""}${rating.reply.slice(0, 120)}`,
      );
    } catch (error) {
      this.logger.warn(`Không tạo được thông báo trả lời đánh giá: ${String(error)}`);
    }
  }

  /** Admin trả lời chat: báo khách kèm 100 ký tự đầu của tin (như `ChatController` của 365sport) */
  async adminChatReplied(customerId: string, text: string) {
    await this.toCustomer(
      customerId,
      "chat_reply",
      "Tin nhắn từ Quản trị viên",
      text.replace(/\s+/g, " ").trim().slice(0, 100),
    );
  }

  /**
   * Thông báo của nhóm (như `TeamController` và `TeamChatController` của 365sport): xin vào, lời mời, bị từ chối, được
   * duyệt, thành viên mới và tin nhắn nhóm. `targetId` là người nhận khi không phải trưởng nhóm.
   */
  async teamEvent(
    teamId: bigint | number,
    event:
      | "join_request"
      | "invite"
      | "request_rejected"
      | "member_joined"
      | "request_approved"
      | "message",
    actorId: string,
    options: { targetId?: string; text?: string } = {},
  ) {
    try {
      const team = await this.prisma.teams.findUnique({
        where: { id: BigInt(teamId) },
        select: { id: true, name: true, leader_customer_id: true },
      });
      if (!team) return;
      const actor = await this.prisma.customers.findUnique({
        where: { id: actorId },
        select: { full_name: true },
      });
      const name = actor?.full_name?.trim() || "Thành viên";
      const quoted = `"${team.name}"`;
      const to = (id: string | undefined, kind: string, title: string, body: string) =>
        id ? this.toCustomer(id, kind, title, body) : undefined;
      if (event === "join_request") {
        await to(
          team.leader_customer_id,
          "team_join_request",
          "Có người xin vào nhóm",
          `${name} xin tham gia nhóm ${quoted}.`,
        );
      } else if (event === "invite") {
        await to(
          options.targetId,
          "team_invite",
          "Lời mời vào nhóm",
          `${name} mời bạn vào nhóm ${quoted}.`,
        );
      } else if (event === "request_rejected") {
        await to(
          options.targetId,
          "team_rejected",
          "Yêu cầu vào nhóm bị từ chối",
          `Trưởng nhóm ${quoted} đã từ chối yêu cầu của bạn.`,
        );
      } else if (event === "member_joined") {
        await to(
          team.leader_customer_id,
          "team_member_joined",
          "Thành viên mới",
          `${name} đã tham gia nhóm ${quoted}.`,
        );
      } else if (event === "request_approved") {
        await to(
          options.targetId,
          "team_approved",
          "Đã vào nhóm",
          `Bạn đã được duyệt vào nhóm ${quoted}.`,
        );
      } else {
        const members = await this.prisma.team_members.findMany({
          where: { team_id: team.id, status: "approved" },
          select: { customer_id: true },
        });
        const ids = new Set([team.leader_customer_id, ...members.map((row) => row.customer_id)]);
        ids.delete(actorId);
        for (const id of ids) {
          await this.toCustomer(
            id,
            "team_message",
            `${team.name}: ${name}`,
            (options.text ?? "").replace(/\s+/g, " ").trim().slice(0, 100),
          );
        }
      }
    } catch (error) {
      this.logger.warn(`Không tạo được thông báo nhóm: ${String(error)}`);
    }
  }

  private async write(userIds: string[], type: string, data: Record<string, unknown>) {
    if (userIds.length === 0) return;
    const now = new Date();
    await this.prisma.notifications.createMany({
      data: userIds.map((id) => ({
        id: randomUUID(),
        type,
        notifiable_type: USER_MODEL,
        notifiable_id: id,
        data: data as object,
        created_at: now,
        updated_at: now,
      })),
    });
  }

  /** Thông báo cho mọi tài khoản của một đối tác (chủ và nhân viên) */
  async toPartner(
    partnerId: string,
    title: string,
    body: string,
    level: NotifyLevel = "info",
    url: string | null = null,
  ) {
    try {
      const users = await this.prisma.users.findMany({
        where: { partner_id: partnerId, deleted_at: null, suspended_at: null },
        select: { id: true },
      });
      await this.write(
        users.map((user) => user.id),
        "booking",
        { title, body, level, url },
      );
    } catch (error) {
      this.logger.warn(`Không ghi được thông báo cho đối tác: ${String(error)}`);
    }
  }

  /** Thông báo cho các quản trị toàn quyền (vai trò trong ADMIN_ROLES) */
  async toSuperAdmins(
    title: string,
    body: string,
    level: NotifyLevel = "info",
    url: string | null = null,
  ) {
    try {
      const roles = this.config.get("ADMIN_ROLES", { infer: true });
      const links = await this.prisma.model_has_roles.findMany({
        where: { model_type: USER_MODEL, roles: { name: { in: roles } } },
        select: { model_id: true },
      });
      const users = await this.prisma.users.findMany({
        where: {
          id: { in: [...new Set(links.map((link) => link.model_id))] },
          deleted_at: null,
          suspended_at: null,
        },
        select: { id: true },
      });
      await this.write(
        users.map((user) => user.id),
        "system",
        { title, body, level, url },
      );
    } catch (error) {
      this.logger.warn(`Không ghi được thông báo cho quản trị: ${String(error)}`);
    }
  }

  /** Thông báo cho phía quản lý sân: đối tác sở hữu sân; sân của nền tảng (không có đối tác) thì báo quản trị toàn quyền */
  async toCourtOwner(
    courtId: bigint | number,
    title: string,
    body: string,
    level: NotifyLevel = "info",
    url: string | null = null,
  ) {
    try {
      const court = await this.prisma.courts.findUnique({
        where: { id: BigInt(courtId) },
        select: { partner_id: true },
      });
      if (court?.partner_id) await this.toPartner(court.partner_id, title, body, level, url);
      else await this.toSuperAdmins(title, body, level, url);
    } catch (error) {
      this.logger.warn(`Không ghi được thông báo cho chủ sân: ${String(error)}`);
    }
  }

  /**
   * Thông báo theo mốc của một đơn đặt sân: lời lẽ gom một chỗ, nơi gọi chỉ báo "đơn nào, chuyện gì". Khách nhận thông
   * báo cho đơn của mình; chủ sân (đối tác, hoặc quản trị với sân của nền tảng) nhận khi có đơn mới, đơn đã thanh toán
   * và khi khách xin huỷ.
   */
  async bookingEvent(
    bookingId: bigint | number,
    event:
      | "created"
      | "paid"
      | "cancelled"
      | "refunded"
      | "expired"
      | "cancel_rejected"
      | "rescheduled"
      | "cancel_requested"
      | "extra_paid"
      | "extra_due"
      | "remaining_paid"
      | "late_payment",
    info: { reason?: string | null; amount?: number | null } = {},
  ) {
    try {
      const row = await this.prisma.court_bookings.findUnique({
        where: { id: BigInt(bookingId) },
        select: {
          id: true,
          code: true,
          status: true,
          court_id: true,
          buyer_name: true,
          total_amount: true,
          deposit_amount: true,
          expires_at: true,
          courts: { select: { name: true } },
          court_booking_slots: {
            where: { status: "active" },
            orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
            take: 1,
            select: { slot_date: true, start_minute: true, end_minute: true },
          },
        },
      });
      if (!row) return;
      const slot = row.court_booking_slots[0];
      const when = slot
        ? `${clock(slot.start_minute)} đến ${clock(slot.end_minute)} ngày ${dmy(slot.slot_date)}`
        : "";
      const where = `${row.courts?.name ?? "sân"}${when ? `, ${when}` : ""}`;
      const code = row.code;
      const buyer = row.buyer_name || "Khách";
      const reason = info.reason ? ` Lý do: ${info.reason}.` : "";
      // Khoản phát sinh và tiền về trễ có thể xảy ra nhiều lần trên một đơn: loại thông báo kèm mốc thời gian để không bị chặn trùng
      const stamp = Date.now().toString(36);
      const owner = (title: string, body: string, level: NotifyLevel = "info") =>
        this.toCourtOwner(row.court_id, title, body, level);

      if (event === "created") {
        if (row.status === "pending") {
          const deadline = row.expires_at ? ` trước ${hm(row.expires_at)}` : "";
          await this.toBooking(
            row.id,
            "booking_created",
            "Đã giữ chỗ, chờ thanh toán",
            `Đơn ${code} tại ${where}. Vui lòng thanh toán ${money(Number(row.deposit_amount))}${deadline} để giữ sân.`,
          );
        } else {
          await this.toBooking(
            row.id,
            "booking_paid",
            "Đặt sân thành công",
            `Đơn ${code} tại ${where} đã được xác nhận.`,
          );
        }
        await owner(
          "Đơn đặt sân mới",
          `${buyer} đặt ${where} (mã ${code}, ${money(Number(row.total_amount))}).`,
        );
      } else if (event === "paid") {
        await this.toBooking(
          row.id,
          "booking_paid",
          "Thanh toán thành công",
          `Đơn ${code} tại ${where} đã được xác nhận. Hẹn gặp bạn tại sân.`,
        );
        await owner(
          "Đơn đã thanh toán",
          `Đơn ${code} của ${buyer} tại ${where} đã được thanh toán.`,
          "success",
        );
      } else if (event === "cancelled") {
        const refund =
          info.amount && info.amount > 0
            ? ` Số tiền hoàn ${money(info.amount)} sẽ được xử lý sớm.`
            : "";
        await this.toBooking(
          row.id,
          "booking_cancelled",
          "Đơn đã bị huỷ",
          `Đơn ${code} tại ${where} đã được huỷ.${reason}${refund}`,
        );
      } else if (event === "refunded") {
        await this.toBooking(
          row.id,
          "booking_refunded",
          "Đã hoàn tiền",
          `Khoản hoàn ${money(info.amount ?? 0)} của đơn ${code} đã được chuyển cho bạn.`,
        );
      } else if (event === "expired") {
        await this.toBooking(
          row.id,
          "payment_failed",
          "Thanh toán không thành công",
          `Đơn ${code} đã quá hạn thanh toán nên bị huỷ, khung giờ được nhả cho khách khác.`,
        );
      } else if (event === "cancel_rejected") {
        await this.toBooking(
          row.id,
          "cancel_rejected",
          "Yêu cầu huỷ chưa được duyệt",
          `Yêu cầu huỷ đơn ${code} chưa được duyệt, đơn vẫn giữ nguyên.${reason}`,
        );
      } else if (event === "rescheduled") {
        await this.toBooking(
          row.id,
          "booking_rescheduled",
          "Đơn đã được đổi giờ",
          `Đơn ${code} đã chuyển sang ${where}.`,
        );
      } else if (event === "cancel_requested") {
        await owner(
          "Khách xin huỷ đơn",
          `${buyer} xin huỷ đơn ${code} tại ${where}.${reason}`,
          "warning",
        );
      } else if (event === "extra_due") {
        // Như `notifyGuestExtra` của 365sport: khách vừa đặt thêm nên có khoản phải trả thêm
        await this.toBooking(
          row.id,
          `booking_extra_due_${stamp}`,
          `Đơn ${code}: phát sinh thêm ${money(info.amount ?? 0)}`,
          "Bạn vừa đặt thêm dịch vụ. Vui lòng thanh toán khoản phát sinh.",
        );
      } else if (event === "extra_paid") {
        await this.toBooking(
          row.id,
          `booking_extra_paid_${stamp}`,
          "Thanh toán khoản phát sinh thành công",
          `Đơn ${code}: ${money(info.amount ?? 0)} đã được xác nhận.`,
        );
      } else if (event === "remaining_paid") {
        await this.toBooking(
          row.id,
          "booking_remaining_paid",
          "Thanh toán phần còn lại thành công",
          `Đơn ${code} tại ${where} đã thanh toán đủ.`,
        );
      } else if (event === "late_payment") {
        // Tiền về sau khi đơn đã hết hạn: báo khách sẽ được hoàn và báo chủ sân cần hoàn (như `Late payment` của 365sport)
        await this.toBooking(
          row.id,
          `booking_late_payment_${stamp}`,
          `Đơn ${code}: cần hoàn tiền`,
          "Bạn đã thanh toán sau khi đơn hết hạn và khung giờ đã được đặt. Chúng tôi sẽ hoàn tiền cho bạn.",
        );
        await owner(
          "Khách chuyển tiền sau khi đơn hết hạn",
          `Đơn ${code} của ${buyer} nhận ${money(info.amount ?? 0)} sau khi hết hạn, cần hoàn lại khách.`,
          "warning",
        );
      }
    } catch (error) {
      this.logger.warn(`Không tạo được thông báo đơn: ${String(error)}`);
    }
  }

  /* ---------- Chuông thông báo của người dùng đang đăng nhập ---------- */

  async mine(userId: string) {
    const where = { notifiable_type: USER_MODEL, notifiable_id: userId };
    const [rows, unread] = await Promise.all([
      this.prisma.notifications.findMany({
        where,
        orderBy: { created_at: "desc" },
        take: 30,
      }),
      this.prisma.notifications.count({ where: { ...where, read_at: null } }),
    ]);
    return {
      unread,
      items: rows.map((row) => {
        const data = (row.data ?? {}) as Record<string, unknown>;
        return {
          id: row.id,
          title: String(data.title ?? ""),
          body: String(data.body ?? ""),
          level: (data.level as NotifyLevel | undefined) ?? "info",
          url: typeof data.url === "string" ? data.url : null,
          read: row.read_at !== null,
          createdAt: row.created_at?.toISOString() ?? null,
        };
      }),
    };
  }

  async markRead(userId: string, id: string | null) {
    const now = new Date();
    await this.prisma.notifications.updateMany({
      where: {
        notifiable_type: USER_MODEL,
        notifiable_id: userId,
        read_at: null,
        ...(id && { id }),
      },
      data: { read_at: now, updated_at: now },
    });
    return this.mine(userId);
  }
}
