import { randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrivateFilesService } from "../media/private-files.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../common/values.js";
import { normalizePhone } from "../auth/credentials.js";
import { BookingsService } from "./bookings.service.js";
import { type TransferProvider, transferRef } from "./payment-transfer.js";
import { type TransferInfo, vietQrUrl } from "./payment-transfer.js";

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** Mã đơn mua gói: chữ G, ngày (yymmdd) và 5 ký tự ngẫu nhiên; khác mã đơn đặt sân (bắt đầu bằng S) để webhook phân biệt */
export const PACKAGE_CODE_PATTERN = /G\d{6}[2-9A-HJ-NP-Z]{5}/g;

/** Chuyển khoản trong vòng chừng này phút kể từ lúc tạo đơn (như 60 phút của 365sport) */
const HOLD_MINUTES = 60;
/** Tải biên lai thì hạn đơn kéo dài ít nhất tới chừng này giờ để admin kịp duyệt */
const PROOF_HOLD_HOURS = 2;

export const createOrderBody = z.object({ planId: zId });

/** Khách vãng lai mua gói: tên và số điện thoại (gói gắn theo số điện thoại, như 365sport) */
export const guestCreateOrderBody = z.object({
  planId: zId,
  buyer: z.object({
    name: z.string().trim().min(2, "Nhập họ tên.").max(255),
    phone: z
      .string()
      .trim()
      .regex(/^(0|\+?84)\d{9}$/, "Số điện thoại không hợp lệ."),
  }),
});
export const guestPhoneQuery = z.object({ phone: z.string().trim().min(9).max(20) });

export const orderQuery = zPage.extend({
  status: z.enum(["all", "pending", "paid", "expired", "cancelled"]).default("all"),
  proof: z.enum(["pending"]).optional(),
});

export const rejectProofBody = z.object({ reason: z.string().trim().max(500).optional() });

type OrderRow = Prisma.court_package_ordersGetPayload<object>;

const newCode = () => {
  const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(2, 10).replaceAll("-", "");
  const tail = Array.from(randomBytes(5), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
  return `G${day}${tail}`;
};

const parseUnitIds = (value: Prisma.JsonValue | null): number[] | null =>
  Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : null;

/**
 * Khách tự mua gói nhiều buổi bằng QR (như đơn `package_purchase` của 365sport): tạo đơn mua gói chờ thanh toán, khách quét
 * VietQR (nội dung là mã đơn), khi tiền về đúng số tiền (webhook Pay2S) hoặc admin duyệt biên lai / xác nhận thì gói được
 * kích hoạt cho khách. Gói chỉ có hiệu lực khi đơn đã thanh toán.
 */
@Injectable()
export class CourtPackageOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: PrivateFilesService,
    private readonly bookings: BookingsService,
  ) {}

  /** Đơn chờ thanh toán đã quá hạn thì chuyển sang hết hạn */
  async sweepExpired() {
    await this.prisma.court_package_orders.updateMany({
      where: { status: "pending", expires_at: { lt: new Date() } },
      data: { status: "expired", updated_at: new Date() },
    });
  }

  private async transferInfo(row: OrderRow): Promise<TransferInfo | null> {
    if (row.status !== "pending") return null;
    const account = await this.bookings.bankAccountFor(row.court_id);
    if (!account) return null;
    const amount = Number(row.amount);
    return {
      ...account,
      amount,
      content: row.code,
      qrUrl: vietQrUrl(account, amount, row.code),
      dueBy: row.expires_at.toISOString(),
      proofStatus: row.bank_transfer_status,
    };
  }

  private async dto(row: OrderRow, admin = false) {
    const court = await this.prisma.courts.findUnique({
      where: { id: row.court_id },
      select: { name: true },
    });
    return {
      id: Number(row.id),
      code: row.code,
      planId: row.plan_id === null ? null : Number(row.plan_id),
      courtId: Number(row.court_id),
      courtName: court?.name ?? "",
      name: row.name,
      sessionsCount: row.sessions_count,
      validityDays: row.validity_days,
      amount: Number(row.amount),
      status: row.status,
      expiresAt: row.expires_at.toISOString(),
      paidAt: row.paid_at?.toISOString() ?? null,
      packageId: row.package_id === null ? null : Number(row.package_id),
      buyerName: row.buyer_name,
      buyerPhone: row.buyer_phone,
      createdAt: row.created_at.toISOString(),
      bankTransferStatus: row.bank_transfer_status,
      ...(admin && { paymentProof: row.payment_proof }),
      transfer: admin ? null : await this.transferInfo(row),
    };
  }

  /* ---------- Khách ---------- */

  /** Tạo đơn mua gói; khách đang có đơn chờ thanh toán cho đúng gói này thì trả lại đơn đó, không tạo thêm */
  async create(user: AuthUser, planId: number, ip: string | null = null) {
    await this.sweepExpired();
    const plan = await this.prisma.court_package_plans.findUnique({
      where: { id: BigInt(planId) },
    });
    if (!plan || !plan.is_active) {
      throw apiError(404, "package_plan_not_found", "Gói không còn được bán.");
    }
    const customer = await this.prisma.customers.findFirst({
      where: { id: user.id, deleted_at: null },
      select: { id: true, full_name: true, phone: true },
    });
    if (!customer) throw apiError(404, "customer_not_found", "Không tìm thấy tài khoản khách.");
    if (!customer.phone) {
      throw apiError(422, "phone_required", "Tài khoản cần có số điện thoại để mua gói.");
    }
    return this.createFromPlan(
      plan,
      {
        customerId: customer.id,
        name: customer.full_name?.trim() || "Khách",
        phone: customer.phone,
      },
      ip,
    );
  }

  /** Khách vãng lai mua gói: không cần tài khoản, gói gắn theo số điện thoại đã nhập */
  async createForGuest(
    planId: number,
    buyer: { name: string; phone: string },
    ip: string | null = null,
  ) {
    await this.sweepExpired();
    const plan = await this.prisma.court_package_plans.findUnique({
      where: { id: BigInt(planId) },
    });
    if (!plan || !plan.is_active) {
      throw apiError(404, "package_plan_not_found", "Gói không còn được bán.");
    }
    const phone = normalizePhone(buyer.phone);
    if (!phone) throw apiError(400, "phone_invalid", "Số điện thoại không hợp lệ.");
    return this.createFromPlan(plan, { customerId: null, name: buyer.name, phone }, ip);
  }

  private async createFromPlan(
    plan: Prisma.court_package_plansGetPayload<object>,
    buyer: { customerId: string | null; name: string; phone: string },
    ip: string | null,
  ) {
    if (!(await this.bookings.bankAccountFor(plan.court_id))) {
      throw apiError(
        422,
        "payment_not_configured",
        "Sân này chưa nhận thanh toán online: chủ sân chưa thiết lập tài khoản nhận tiền. Vui lòng liên hệ sân để mua gói.",
      );
    }
    const open = await this.prisma.court_package_orders.findFirst({
      where: {
        plan_id: plan.id,
        status: "pending",
        ...(buyer.customerId
          ? { customer_id: buyer.customerId }
          : { customer_id: null, buyer_phone: buyer.phone }),
      },
    });
    if (open) return this.dto(open);
    // Như 365sport: mua gói cũng bị giới hạn tạo đơn theo IP, tính chung với đơn đặt sân
    await this.bookings.assertRateLimit(ip);

    const now = new Date();
    const row = await this.prisma.court_package_orders.create({
      data: {
        code: newCode(),
        creator_ip: ip,
        plan_id: plan.id,
        partner_id: plan.partner_id,
        court_id: plan.court_id,
        customer_id: buyer.customerId,
        buyer_name: buyer.name,
        buyer_phone: buyer.phone,
        name: plan.name,
        sessions_count: plan.sessions_count,
        unit_ids: parseUnitIds(plan.unit_ids) ?? undefined,
        validity_days: plan.validity_days,
        amount: plan.price,
        expires_at: new Date(now.getTime() + HOLD_MINUTES * 60_000),
        created_at: now,
        updated_at: now,
      },
    });
    return this.dto(row);
  }

  private async own(user: AuthUser, code: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_package_orders.findUnique({ where: { code } });
    if (!row || row.customer_id !== user.id) {
      throw apiError(404, "package_order_not_found", "Không tìm thấy đơn mua gói.");
    }
    return row;
  }

  async get(user: AuthUser, code: string) {
    return this.dto(await this.own(user, code));
  }

  /** Đơn mua gói của khách vãng lai: mã đơn kèm số điện thoại, sai một trong hai đều báo không tìm thấy */
  private async guestOwn(code: string, phoneInput: string) {
    await this.sweepExpired();
    const row = await this.prisma.court_package_orders.findUnique({ where: { code } });
    const phone = normalizePhone(phoneInput);
    if (!row || row.customer_id !== null || !phone || row.buyer_phone !== phone) {
      throw apiError(404, "package_order_not_found", "Không tìm thấy đơn mua gói.");
    }
    return row;
  }

  async getForGuest(code: string, phone: string) {
    return this.dto(await this.guestOwn(code, phone));
  }

  async uploadForGuest(
    code: string,
    phone: string,
    file: { buffer: Buffer; size: number } | undefined,
  ) {
    const row = await this.guestOwn(code, phone);
    return this.saveProof(row, file);
  }

  /** Tải ảnh biên lai: đơn chờ duyệt, hạn đơn kéo dài để admin kịp đối chiếu */
  async upload(user: AuthUser, code: string, file: { buffer: Buffer; size: number } | undefined) {
    return this.saveProof(await this.own(user, code), file);
  }

  private async saveProof(row: OrderRow, file: { buffer: Buffer; size: number } | undefined) {
    if (row.status !== "pending") {
      throw apiError(422, "order_not_pending", "Đơn này không còn chờ thanh toán.");
    }
    const { path } = await this.files.saveProof(file);
    const hold = new Date(Date.now() + PROOF_HOLD_HOURS * 3_600_000);
    const updated = await this.prisma.court_package_orders.update({
      where: { id: row.id },
      data: {
        payment_proof: path,
        bank_transfer_status: "pending",
        proof_uploaded_at: new Date(),
        ...(row.expires_at < hold ? { expires_at: hold } : {}),
        updated_at: new Date(),
      },
    });
    return this.dto(updated);
  }

  /* ---------- Kích hoạt gói ---------- */

  private async notify(row: OrderRow, kind: string, title: string, body: string) {
    try {
      await this.prisma.court_booking_notifications.create({
        data: { customer_id: row.customer_id, buyer_phone: row.buyer_phone, kind, title, body },
      });
    } catch {
      // Bỏ qua: gói đã kích hoạt
    }
  }

  /**
   * Đơn đã thanh toán: tạo gói cho khách theo bản chụp trong đơn (số buổi, phạm vi, hạn) rồi đánh dấu đơn đã trả. Đơn đã
   * kích hoạt rồi thì không làm lại; đơn đã huỷ không kích hoạt.
   */
  async activate(
    db: Prisma.TransactionClient,
    id: bigint,
    options: { ref?: string; adminId?: string; note?: string },
  ): Promise<OrderRow> {
    await db.$executeRaw`select pg_advisory_xact_lock(hashtext(${`package-order:${id}`}))`;
    const row = await db.court_package_orders.findUniqueOrThrow({ where: { id } });
    if (row.package_id !== null) return row;
    if (row.status === "cancelled") {
      throw apiError(409, "order_cancelled", "Đơn đã huỷ, không kích hoạt được.");
    }
    const now = new Date();
    const created = await db.court_customer_packages.create({
      data: {
        plan_id: row.plan_id,
        partner_id: row.partner_id,
        customer_id: row.customer_id,
        buyer_phone: row.buyer_phone,
        buyer_name: row.buyer_name,
        court_id: row.court_id,
        unit_ids: parseUnitIds(row.unit_ids) ?? undefined,
        name: row.name,
        sessions_total: row.sessions_count,
        sessions_remaining: row.sessions_count,
        price_paid: row.amount,
        purchased_at: now,
        expires_at: row.validity_days
          ? new Date(now.getTime() + row.validity_days * 86_400_000)
          : null,
        sale_channel: "online",
        created_by: options.adminId ?? null,
      },
    });
    return db.court_package_orders.update({
      where: { id },
      data: {
        status: "paid",
        paid_at: now,
        package_id: created.id,
        provider_ref: options.ref ?? row.provider_ref,
        bank_transfer_status: row.payment_proof ? "approved" : row.bank_transfer_status,
        updated_at: now,
      },
    });
  }

  private async afterPaid(row: OrderRow) {
    await this.notify(
      row,
      "package_paid",
      "Đã kích hoạt gói",
      `Gói ${row.name} (${row.sessions_count} buổi) đã được kích hoạt. Bạn dùng được ngay khi đặt sân.`,
    );
  }

  /**
   * Tiền về qua webhook: chỉ tự kích hoạt khi số tiền khớp tuyệt đối (như đơn đặt sân), đơn còn chờ hoặc vừa hết hạn mà tiền
   * đã về. Trả `null` nếu nội dung chuyển khoản không có mã đơn mua gói.
   */
  async receive(tx: {
    provider?: TransferProvider;
    id: string;
    amount: number;
    content: string;
    accountNumber: string | null;
  }): Promise<"package_confirmed" | "duplicate" | "amount_mismatch" | "account_mismatch" | null> {
    const clean = tx.content.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const codes = [...new Set(clean.match(PACKAGE_CODE_PATTERN) ?? [])];
    let order: OrderRow | null = null;
    for (const code of codes) {
      order = await this.prisma.court_package_orders.findUnique({ where: { code } });
      if (order) break;
    }
    if (!order) return null;
    const ref = transferRef(tx);
    if (order.provider_ref === ref) return "duplicate";
    const expected = await this.bookings.bankAccountFor(order.court_id);
    if (expected && tx.accountNumber && tx.accountNumber !== expected.accountNumber) {
      return "account_mismatch";
    }
    if (
      order.package_id !== null ||
      order.status === "cancelled" ||
      tx.amount !== Number(order.amount)
    ) {
      return "amount_mismatch";
    }
    const orderId = order.id;
    const paid = await this.prisma.$transaction((db) => this.activate(db, orderId, { ref }));
    if (paid.provider_ref === ref) await this.afterPaid(paid);
    return paid.provider_ref === ref ? "package_confirmed" : "duplicate";
  }

  /* ---------- Admin ---------- */

  async list(query: z.infer<typeof orderQuery>) {
    await this.sweepExpired();
    const where: Prisma.court_package_ordersWhereInput = {
      ...(query.status !== "all" && { status: query.status }),
      ...(query.proof && { bank_transfer_status: "pending" }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.court_package_orders.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_package_orders.count({ where }),
    ]);
    const items = [];
    for (const row of rows) items.push(await this.dto(row, true));
    return { items, total, page: query.page, limit: query.limit };
  }

  private async byId(id: number) {
    const row = await this.prisma.court_package_orders.findUnique({ where: { id: BigInt(id) } });
    if (!row) throw apiError(404, "package_order_not_found", "Không tìm thấy đơn mua gói.");
    return row;
  }

  /** Admin xác nhận đã nhận tiền (duyệt biên lai hoặc đối chiếu sao kê): kích hoạt gói cho khách */
  async confirm(user: AuthUser, id: number) {
    const row = await this.byId(id);
    if (row.package_id !== null) {
      throw apiError(409, "already_paid", "Đơn này đã được kích hoạt gói.");
    }
    const paid = await this.prisma.$transaction((db) =>
      this.activate(db, row.id, { adminId: user.id }),
    );
    await this.afterPaid(paid);
    return this.dto(paid, true);
  }

  /** Từ chối biên lai chưa hợp lệ: đơn còn chờ, khách tải lại ảnh khác */
  async rejectProof(id: number, reason: string | undefined) {
    const row = await this.byId(id);
    if (row.bank_transfer_status !== "pending") {
      throw apiError(422, "proof_not_pending", "Đơn này không có biên lai chờ duyệt.");
    }
    const updated = await this.prisma.court_package_orders.update({
      where: { id: row.id },
      data: { bank_transfer_status: "rejected", updated_at: new Date() },
    });
    await this.notify(
      row,
      "package_proof_rejected",
      "Biên lai chưa hợp lệ",
      `Đơn mua gói ${row.code}: ${reason?.trim() || "ảnh biên lai chưa hợp lệ"}. Vui lòng tải lại ảnh biên lai.`,
    );
    return this.dto(updated, true);
  }

  /** Huỷ đơn chưa thanh toán */
  async cancel(id: number) {
    const row = await this.byId(id);
    if (row.package_id !== null) {
      throw apiError(409, "already_paid", "Đơn đã kích hoạt gói, không huỷ được.");
    }
    const updated = await this.prisma.court_package_orders.update({
      where: { id: row.id },
      data: { status: "cancelled", updated_at: new Date() },
    });
    return this.dto(updated, true);
  }
}
