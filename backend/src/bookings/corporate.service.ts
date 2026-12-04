import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

type Db = Prisma.TransactionClient;
type Row = Prisma.court_corporate_accountsGetPayload<Record<string, never>>;

const text = (max: number) => z.string().trim().max(max);

/** Thêm hoặc sửa tài khoản doanh nghiệp (như CorporateAccountController của 365sport) */
export const corporateBody = z.object({
  partnerId: z.string().uuid().nullish(),
  companyName: text(255).min(1, "Nhập tên công ty."),
  taxCode: text(50).nullish(),
  contactName: text(255).min(1, "Nhập người liên hệ."),
  contactPhone: text(20).min(1, "Nhập số điện thoại liên hệ."),
  contactEmail: text(255).email("Email không hợp lệ.").or(z.literal("")).nullish(),
  billingAddress: text(1000).nullish(),
  monthlyHourQuota: z.number().min(0).max(100_000),
  cycleStartDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
  status: z.enum(["active", "suspended"]).default("active"),
  notes: text(2000).nullish(),
});
export type CorporateBody = z.infer<typeof corporateBody>;

export const corporateListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export const employeeBody = z.object({ phone: z.string().trim().min(6).max(20) });

const num = (value: Prisma.Decimal | number) => Number(value);
const round2 = (value: number) => Math.round(value * 100) / 100;
const dateText = (value: Date) => value.toISOString().slice(0, 10);
/** Ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD) */
const vnToday = (now: Date) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

const view = (row: Row, employeeCount?: number) => {
  const quota = num(row.monthly_hour_quota);
  const used = num(row.hours_used_current_cycle);
  return {
    id: Number(row.id),
    partnerId: row.partner_id,
    companyName: row.company_name,
    taxCode: row.tax_code,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    billingAddress: row.billing_address,
    monthlyHourQuota: quota,
    hoursUsed: used,
    hoursRemaining: Math.max(0, round2(quota - used)),
    cycleStartDate: dateText(row.cycle_start_date),
    status: row.status,
    notes: row.notes,
    ...(employeeCount === undefined ? {} : { employeeCount }),
  };
};

/**
 * Khách doanh nghiệp (như CorporateAccount của 365sport): một công ty có hạn mức giờ sân mỗi kỳ dùng chung cho nhân viên.
 * Nhân viên (khách thường) đặt sân tại quầy bằng hạn mức thì đơn xác nhận ngay, giờ trừ nguyên tử vào kỳ hiện tại; công
 * ty trả một lần mỗi kỳ theo bảng kê, admin "chốt kỳ" để về 0 giờ và sang kỳ mới.
 */
@Injectable()
export class CorporateService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: { search?: string; status?: string }) {
    const rows = await this.prisma.court_corporate_accounts.findMany({
      where: {
        deleted_at: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.search
          ? {
              OR: [
                { company_name: { contains: query.search, mode: "insensitive" } },
                { tax_code: { contains: query.search, mode: "insensitive" } },
                { contact_phone: { contains: query.search } },
              ],
            }
          : {}),
      },
      orderBy: { id: "desc" },
      take: 300,
    });
    const counts = await this.prisma.court_corporate_employees.groupBy({
      by: ["account_id"],
      where: { account_id: { in: rows.map((row) => row.id) }, removed_at: null },
      _count: { _all: true },
    });
    const byAccount = new Map(counts.map((row) => [row.account_id, row._count._all]));
    return rows.map((row) => view(row, byAccount.get(row.id) ?? 0));
  }

  private async row(id: number): Promise<Row> {
    const row = await this.prisma.court_corporate_accounts.findFirst({
      where: { id: BigInt(id), deleted_at: null },
    });
    if (!row) throw apiError(404, "not_found", "Không tìm thấy tài khoản doanh nghiệp.");
    return row;
  }

  async get(id: number) {
    return view(await this.row(id));
  }

  async save(id: number | null, body: CorporateBody) {
    if (body.partnerId) {
      const found = await this.prisma.partners.count({ where: { id: body.partnerId } });
      if (!found) throw apiError(400, "invalid_partner", "Đối tác không hợp lệ.");
    }
    const now = new Date();
    const data = {
      company_name: body.companyName,
      tax_code: body.taxCode || null,
      contact_name: body.contactName,
      contact_phone: body.contactPhone,
      contact_email: body.contactEmail || null,
      billing_address: body.billingAddress || null,
      monthly_hour_quota: body.monthlyHourQuota,
      status: body.status,
      notes: body.notes || null,
      updated_at: now,
    };
    if (id === null) {
      const row = await this.prisma.court_corporate_accounts.create({
        data: {
          ...data,
          partner_id: body.partnerId ?? null,
          cycle_start_date: new Date(`${body.cycleStartDate ?? vnToday(now)}T00:00:00Z`),
          created_at: now,
        },
      });
      return view(row);
    }
    await this.row(id);
    const row = await this.prisma.court_corporate_accounts.update({
      where: { id: BigInt(id) },
      data: {
        ...data,
        partner_id: body.partnerId ?? null,
        ...(body.cycleStartDate
          ? { cycle_start_date: new Date(`${body.cycleStartDate}T00:00:00Z`) }
          : {}),
      },
    });
    return view(row);
  }

  async remove(id: number) {
    await this.row(id);
    const used = await this.prisma.court_bookings.count({
      where: { corporate_account_id: BigInt(id), status: { in: ["pending", "confirmed"] } },
    });
    if (used > 0) {
      throw apiError(
        409,
        "in_use",
        "Công ty còn đơn đặt sân chưa kết thúc. Hãy tạm ngưng thay vì xoá.",
      );
    }
    await this.prisma.court_corporate_accounts.update({
      where: { id: BigInt(id) },
      data: { deleted_at: new Date(), updated_at: new Date() },
    });
    return { ok: true };
  }

  /* ---------- Nhân viên ---------- */

  async employees(id: number, includeRemoved: boolean) {
    await this.row(id);
    const rows = await this.prisma.court_corporate_employees.findMany({
      where: { account_id: BigInt(id), ...(includeRemoved ? {} : { removed_at: null }) },
      orderBy: { added_at: "desc" },
    });
    const customers = await this.prisma.customers.findMany({
      where: { id: { in: rows.map((row) => row.customer_id) } },
      select: { id: true, full_name: true, phone: true },
    });
    const byId = new Map(customers.map((customer) => [customer.id, customer]));
    return rows.map((row) => ({
      id: Number(row.id),
      customerId: row.customer_id,
      fullName: byId.get(row.customer_id)?.full_name ?? null,
      phone: byId.get(row.customer_id)?.phone ?? null,
      addedAt: row.added_at.toISOString(),
      removedAt: row.removed_at?.toISOString() ?? null,
    }));
  }

  async addEmployee(id: number, phone: string) {
    await this.row(id);
    const customer = await this.prisma.customers.findFirst({
      where: { phone, deleted_at: null },
      select: { id: true },
    });
    if (!customer) {
      throw apiError(404, "customer_not_found", "Không có khách hàng nào dùng số điện thoại này.");
    }
    const exists = await this.prisma.court_corporate_employees.count({
      where: { account_id: BigInt(id), customer_id: customer.id, removed_at: null },
    });
    if (exists) {
      throw apiError(409, "already_employee", "Khách này đã là nhân viên của công ty.");
    }
    await this.prisma.court_corporate_employees.create({
      data: { account_id: BigInt(id), customer_id: customer.id },
    });
    return this.employees(id, false);
  }

  async removeEmployee(id: number, employeeId: number) {
    await this.row(id);
    const done = await this.prisma.court_corporate_employees.updateMany({
      where: { id: BigInt(employeeId), account_id: BigInt(id), removed_at: null },
      data: { removed_at: new Date() },
    });
    if (done.count === 0) throw apiError(404, "not_found", "Không tìm thấy nhân viên.");
    return this.employees(id, false);
  }

  /* ---------- Bảng kê và chốt kỳ ---------- */

  /** Bảng kê của kỳ hiện tại: các đơn đã trừ hạn mức từ ngày bắt đầu kỳ (trừ đơn huỷ), kèm tổng giờ và giá trị tham chiếu */
  async statement(id: number) {
    const account = await this.row(id);
    const bookings = await this.prisma.court_bookings.findMany({
      where: {
        corporate_account_id: account.id,
        status: { in: ["confirmed", "completed"] },
        created_at: { gte: account.cycle_start_date },
      },
      include: {
        courts: { select: { name: true } },
        court_booking_slots: {
          where: { status: "active" },
          select: { slot_date: true, start_minute: true, end_minute: true },
          orderBy: [{ slot_date: "asc" }, { start_minute: "asc" }],
        },
      },
      orderBy: { id: "asc" },
    });
    const items = bookings.map((booking) => ({
      id: Number(booking.id),
      code: booking.code,
      courtName: booking.courts.name,
      buyerName: booking.buyer_name,
      buyerPhone: booking.buyer_phone,
      createdAt: booking.created_at?.toISOString() ?? null,
      hours: num(booking.corporate_hours ?? 0),
      referenceValue: Number(booking.total_amount),
      slots: booking.court_booking_slots.map((slot) => ({
        date: dateText(slot.slot_date),
        startMinute: slot.start_minute,
        endMinute: slot.end_minute,
      })),
    }));
    return {
      account: view(account),
      periodFrom: dateText(account.cycle_start_date),
      periodTo: vnToday(new Date()),
      items,
      totalHours: round2(items.reduce((sum, item) => sum + item.hours, 0)),
      totalReferenceValue: items.reduce((sum, item) => sum + item.referenceValue, 0),
    };
  }

  /** Chốt kỳ: về 0 giờ đã dùng và dời ngày bắt đầu kỳ thêm một tháng (như `closeCycle` của 365sport) */
  async closeCycle(id: number) {
    return this.prisma.$transaction(async (db) => {
      const locked = await db.$queryRaw<{ id: bigint; cycle: Date }[]>`
        select id, cycle_start_date as cycle from court_corporate_accounts
        where id = ${BigInt(id)} and deleted_at is null for update`;
      const found = locked[0];
      if (!found) throw apiError(404, "not_found", "Không tìm thấy tài khoản doanh nghiệp.");
      const next = new Date(found.cycle);
      const day = next.getUTCDate();
      next.setUTCDate(1);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const last = new Date(
        Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
      ).getUTCDate();
      next.setUTCDate(Math.min(day, last));
      const row = await db.court_corporate_accounts.update({
        where: { id: BigInt(id) },
        data: { hours_used_current_cycle: 0, cycle_start_date: next, updated_at: new Date() },
      });
      return view(row);
    });
  }

  /* ---------- Dùng hạn mức khi đặt sân ---------- */

  /** Danh sách công ty còn hoạt động cho ô chọn ở form tạo đơn */
  async options() {
    const rows = await this.prisma.court_corporate_accounts.findMany({
      where: { deleted_at: null, status: "active" },
      orderBy: { company_name: "asc" },
    });
    return rows.map((row) => view(row));
  }

  /**
   * Kiểm tra trước khi tạo đơn: công ty hoạt động, cùng đối tác với sân, người đặt là nhân viên đang hoạt động và đủ
   * hạn mức. Trả số giờ cần dùng.
   */
  async assertUsable(
    accountId: number,
    court: { partnerId: string | null },
    customerId: string | null,
    slots: { startMinute: number; endMinute: number }[],
  ): Promise<number> {
    const account = await this.prisma.court_corporate_accounts.findFirst({
      where: { id: BigInt(accountId), deleted_at: null },
    });
    if (!account || account.status !== "active") {
      throw apiError(
        422,
        "corporate_invalid",
        "Tài khoản doanh nghiệp không tồn tại hoặc đã bị tạm ngưng.",
      );
    }
    if (account.partner_id && account.partner_id !== court.partnerId) {
      throw apiError(
        422,
        "corporate_partner",
        "Tài khoản doanh nghiệp này không thuộc đối tác sở hữu sân đang đặt.",
      );
    }
    const employee = customerId
      ? await this.prisma.court_corporate_employees.count({
          where: { account_id: account.id, customer_id: customerId, removed_at: null },
        })
      : 0;
    if (!employee) {
      throw apiError(
        422,
        "corporate_employee",
        "Người đặt chưa là nhân viên của công ty này. Thêm họ vào danh sách nhân viên trước.",
      );
    }
    const hours = round2(
      slots.reduce((sum, slot) => sum + (slot.endMinute - slot.startMinute) / 60, 0),
    );
    const remaining = num(account.monthly_hour_quota) - num(account.hours_used_current_cycle);
    if (remaining + 0.0001 < hours) {
      throw apiError(
        422,
        "corporate_quota",
        `Công ty không còn đủ hạn mức giờ trong kỳ này (còn ${round2(Math.max(0, remaining))} giờ, cần ${hours} giờ).`,
      );
    }
    return hours;
  }

  /** Trừ giờ có điều kiện trong cùng transaction tạo đơn: hai đơn cùng lúc không vượt hạn mức */
  async consume(db: Db, accountId: bigint, hours: number) {
    const done = await db.$executeRaw`
      update court_corporate_accounts
      set hours_used_current_cycle = hours_used_current_cycle + ${hours}, updated_at = now()
      where id = ${accountId} and status = 'active'
        and monthly_hour_quota - hours_used_current_cycle + 0.0001 >= ${hours}`;
    if (done === 0) {
      throw apiError(
        409,
        "corporate_quota",
        "Hạn mức giờ của công ty vừa bị dùng hết bởi một đơn khác. Vui lòng thử lại.",
      );
    }
  }

  /** Đơn huỷ hoặc xoá: trả giờ về hạn mức nếu đơn thuộc kỳ hiện tại (kỳ đã chốt thì không trả) */
  async release(db: Db, bookingIds: bigint[]) {
    const rows = await db.court_bookings.findMany({
      where: { id: { in: bookingIds }, corporate_account_id: { not: null } },
      select: { id: true, corporate_account_id: true, corporate_hours: true, created_at: true },
    });
    for (const row of rows) {
      if (!row.corporate_account_id || !row.corporate_hours) continue;
      await db.$executeRaw`
        update court_corporate_accounts
        set hours_used_current_cycle = greatest(0, hours_used_current_cycle - ${num(row.corporate_hours)}),
            updated_at = now()
        where id = ${row.corporate_account_id} and cycle_start_date <= ${row.created_at}::date`;
      await db.court_bookings.update({
        where: { id: row.id },
        data: { corporate_hours: 0 },
      });
    }
  }
}
