import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../rooms/values.js";

const VN_OFFSET = "+07:00";
const zMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Tháng phải dạng YYYY-MM.");
const zDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày có dạng YYYY-MM-DD.");
const when = z
  .string()
  .datetime({ offset: true, message: "Thời điểm không hợp lệ." })
  .nullish()
  .transform((value) => (value ? new Date(value) : null));
const note = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);

/** Số ngày công chuẩn của một tháng, dùng chia lương cố định ra tiền một ngày nghỉ không phép (như STANDARD_WORK_DAYS) */
export const STANDARD_WORK_DAYS = 26;
export const ATTENDANCE_STATUSES = ["present", "late", "absent", "leave", "day_off"] as const;

export const attendanceQuery = z.object({ partnerId: z.string().uuid(), month: zMonth });
export const attendanceBody = z.object({
  employeeId: zId,
  workDate: zDay,
  status: z.enum(ATTENDANCE_STATUSES).default("present"),
  checkInAt: when,
  checkOutAt: when,
  note: note(500),
});
export const consultationQuery = zPage.extend({
  partnerId: z.string().uuid().optional(),
  employeeId: zId.optional(),
  month: zMonth.optional(),
});
export const consultationBody = z.object({
  employeeId: zId,
  customerName: note(255),
  customerPhone: note(255),
  note: note(2000),
  consultedAt: when,
});
export const payrollQuery = z.object({ partnerId: z.string().uuid(), month: zMonth.optional() });
export const periodsQuery = zPage.extend({ partnerId: z.string().uuid().optional() });
export const closeBody = z.object({ partnerId: z.string().uuid(), month: zMonth });
export const payBody = z.object({ method: z.enum(["cash", "transfer"]) });

const monthStart = (month: string) => new Date(`${month}-01T00:00:00${VN_OFFSET}`);
const nextMonth = (month: string) => {
  const [year, index] = month.split("-").map(Number) as [number, number];
  return index === 12 ? `${year + 1}-01` : `${year}-${String(index + 1).padStart(2, "0")}`;
};
const currentMonth = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).slice(0, 7);
const toDay = (value: string) => new Date(`${value}T00:00:00Z`);
const dayStr = (value: Date) => value.toISOString().slice(0, 10);

type EmployeeFull = Prisma.employeesGetPayload<{
  include: { employee_allowances: true; employee_deductions: true };
}>;
type Slip = Prisma.payroll_slipsGetPayload<object>;

type Figures = {
  employeeId: number;
  employeeName: string;
  employeeCode: string | null;
  baseAmount: number;
  pieceRateAmount: number;
  allowancesTotal: number;
  deductionsTotal: number;
  absenceDeduction: number;
  daysPresent: number;
  daysAbsent: number;
  daysLeave: number;
  finalAmount: number;
  breakdown: {
    salaryType: string | null;
    isPieceRate: boolean;
    cleaningCount: number;
    cleaningRate: number;
    consultationCount: number;
    consultationRate: number;
    standardWorkDays: number;
    allowances: { name: string; amount: number }[];
    deductions: { name: string; amount: number }[];
  };
};

const slipDto = (row: Slip) => ({
  id: Number(row.id),
  employeeId: Number(row.employee_id),
  employeeName: row.employee_name,
  employeeCode: row.employee_code,
  baseAmount: Number(row.base_amount),
  pieceRateAmount: Number(row.piece_rate_amount),
  allowancesTotal: Number(row.allowances_total),
  deductionsTotal: Number(row.deductions_total),
  absenceDeduction: Number(row.absence_deduction),
  daysPresent: row.days_present,
  daysAbsent: row.days_absent,
  daysLeave: row.days_leave,
  finalAmount: Number(row.final_amount),
  breakdown: row.breakdown as Figures["breakdown"] | null,
  paidAt: row.paid_at?.toISOString() ?? null,
  paymentMethod: row.payment_method,
});

/**
 * Chấm công, nhật ký tư vấn và bảng lương theo tháng (như PayrollService của 365sport).
 *   Thực nhận = lương cơ bản (hoặc lương theo lượt của chính tháng đó) + phụ cấp − khấu trừ − trừ nghỉ không phép
 *   Trừ nghỉ không phép = lương cơ bản / 26 × số ngày nghỉ không phép (chỉ lương cố định, không vượt lương cơ bản).
 * Nghỉ phép có lương, ngày nghỉ theo lịch và đi muộn không bị trừ. Chốt kỳ lưu ảnh chụp từng phiếu nên đổi mẫu lương
 * sau đó không làm đổi lương đã chốt; mở lại kỳ chỉ được khi chưa có phiếu nào đã trả.
 */
@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  /* ---------- Chấm công ---------- */

  async attendance(query: z.infer<typeof attendanceQuery>) {
    const first = toDay(`${query.month}-01`);
    const last = toDay(`${nextMonth(query.month)}-01`);
    const [employees, records] = await Promise.all([
      this.prisma.employees.findMany({
        where: { partner_id: query.partnerId, is_active: true },
        select: { id: true, name: true, employee_code: true },
        orderBy: { name: "asc" },
      }),
      this.prisma.employee_attendances.findMany({
        where: { partner_id: query.partnerId, work_date: { gte: first, lt: last } },
        orderBy: [{ work_date: "asc" }, { id: "asc" }],
      }),
    ]);
    return {
      employees: employees.map((row) => ({
        id: Number(row.id),
        name: row.name ?? "",
        code: row.employee_code,
      })),
      records: records.map((row) => ({
        id: Number(row.id),
        employeeId: Number(row.employee_id),
        workDate: dayStr(row.work_date),
        status: row.status,
        checkInAt: row.check_in_at?.toISOString() ?? null,
        checkOutAt: row.check_out_at?.toISOString() ?? null,
        workedMinutes: row.worked_minutes,
        note: row.note,
        source: row.source,
      })),
    };
  }

  /** Ghi (hoặc sửa) chấm công một ngày của một nhân viên; số phút làm tự tính khi đủ giờ vào và giờ ra */
  async saveAttendance(user: AuthUser, body: z.infer<typeof attendanceBody>) {
    const employee = await this.prisma.employees.findUnique({
      where: { id: BigInt(body.employeeId) },
      select: { id: true, partner_id: true },
    });
    if (!employee) throw apiError(404, "employee_not_found", "Không tìm thấy nhân viên.");
    if (body.checkInAt && body.checkOutAt && body.checkOutAt <= body.checkInAt) {
      throw apiError(422, "invalid_time", "Giờ ra phải sau giờ vào.");
    }
    const minutes =
      body.checkInAt && body.checkOutAt
        ? Math.min(
            65535,
            Math.round((body.checkOutAt.getTime() - body.checkInAt.getTime()) / 60_000),
          )
        : null;
    const now = new Date();
    const data = {
      partner_id: employee.partner_id,
      status: body.status,
      check_in_at: body.checkInAt,
      check_out_at: body.checkOutAt,
      worked_minutes: minutes,
      note: body.note,
      updated_at: now,
    };
    const row = await this.prisma.employee_attendances.upsert({
      where: {
        employee_id_work_date: { employee_id: employee.id, work_date: toDay(body.workDate) },
      },
      create: {
        ...data,
        employee_id: employee.id,
        work_date: toDay(body.workDate),
        source: "manual",
        created_by: user.id,
      },
      update: data,
    });
    return { id: Number(row.id) };
  }

  async removeAttendance(id: number) {
    const done = await this.prisma.employee_attendances.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "not_found", "Không tìm thấy dòng chấm công.");
    return { id };
  }

  /* ---------- Nhật ký tư vấn ---------- */

  async consultations(query: z.infer<typeof consultationQuery>) {
    const where: Prisma.employee_consultation_logsWhereInput = {
      ...(query.partnerId && { partner_id: query.partnerId }),
      ...(query.employeeId && { employee_id: BigInt(query.employeeId) }),
      ...(query.month && {
        consulted_at: { gte: monthStart(query.month), lt: monthStart(nextMonth(query.month)) },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.employee_consultation_logs.findMany({
        where,
        orderBy: { consulted_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.employee_consultation_logs.count({ where }),
    ]);
    const employees = await this.prisma.employees.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.employee_id))] } },
      select: { id: true, name: true },
    });
    const names = new Map(employees.map((row) => [Number(row.id), row.name ?? ""]));
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        employeeId: Number(row.employee_id),
        employeeName: names.get(Number(row.employee_id)) ?? "",
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        note: row.note,
        consultedAt: row.consulted_at.toISOString(),
      })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async createConsultation(body: z.infer<typeof consultationBody>) {
    const employee = await this.prisma.employees.findUnique({
      where: { id: BigInt(body.employeeId) },
      select: { id: true, partner_id: true },
    });
    if (!employee) throw apiError(404, "employee_not_found", "Không tìm thấy nhân viên.");
    const now = new Date();
    const row = await this.prisma.employee_consultation_logs.create({
      data: {
        partner_id: employee.partner_id,
        employee_id: employee.id,
        customer_name: body.customerName,
        customer_phone: body.customerPhone,
        note: body.note,
        consulted_at: body.consultedAt ?? now,
        created_at: now,
        updated_at: now,
      },
    });
    return { id: Number(row.id) };
  }

  async removeConsultation(id: number) {
    const done = await this.prisma.employee_consultation_logs.deleteMany({
      where: { id: BigInt(id) },
    });
    if (done.count === 0) throw apiError(404, "not_found", "Không tìm thấy lượt tư vấn.");
    return { id };
  }

  /* ---------- Bảng lương ---------- */

  private async types(rows: EmployeeFull[]) {
    const [salaryTypes, allowanceTypes, deductionTypes] = await Promise.all([
      this.prisma.salary_types.findMany({
        where: {
          id: { in: rows.map((r) => r.salary_type_id).filter((id): id is bigint => id !== null) },
        },
      }),
      this.prisma.allowance_types.findMany({ select: { id: true, name: true } }),
      this.prisma.deduction_types.findMany({ select: { id: true, name: true } }),
    ]);
    return {
      salary: new Map(salaryTypes.map((type) => [Number(type.id), type])),
      allowance: new Map(allowanceTypes.map((type) => [Number(type.id), type.name])),
      deduction: new Map(deductionTypes.map((type) => [Number(type.id), type.name])),
    };
  }

  private async figures(rows: EmployeeFull[], month: string): Promise<Figures[]> {
    if (!rows.length) return [];
    const start = monthStart(month);
    const end = monthStart(nextMonth(month));
    const ids = rows.map((row) => row.id);
    const [types, statuses, cleaning, consulting] = await Promise.all([
      this.types(rows),
      this.prisma.employee_attendances.groupBy({
        by: ["employee_id", "status"],
        where: {
          employee_id: { in: ids },
          work_date: { gte: toDay(`${month}-01`), lt: toDay(`${nextMonth(month)}-01`) },
        },
        _count: { _all: true },
      }),
      this.prisma.room_cleaning_logs.groupBy({
        by: ["employee_id"],
        where: { employee_id: { in: ids }, cleaned_at: { gte: start, lt: end } },
        _count: { _all: true },
      }),
      this.prisma.employee_consultation_logs.groupBy({
        by: ["employee_id"],
        where: { employee_id: { in: ids }, consulted_at: { gte: start, lt: end } },
        _count: { _all: true },
      }),
    ]);
    const countOf = (id: bigint, status: string) =>
      statuses.find((row) => row.employee_id === id && row.status === status)?._count._all ?? 0;
    const piece = (list: { employee_id: bigint | null; _count: { _all: number } }[], id: bigint) =>
      list.find((row) => row.employee_id === id)?._count._all ?? 0;

    return rows.map((employee) => {
      const type = employee.salary_type_id
        ? types.salary.get(Number(employee.salary_type_id))
        : null;
      const isPiece = type?.calc_type === "piece_rate";
      const cleaningRate = Number(type?.room_cleaning_rate ?? 0);
      const consultRate = Number(type?.consultation_rate ?? 0);
      const cleaningCount = isPiece ? piece(cleaning, employee.id) : 0;
      const consultCount = isPiece ? piece(consulting, employee.id) : 0;
      const pieceAmount = Math.round(cleaningCount * cleaningRate + consultCount * consultRate);
      const base = isPiece ? 0 : Math.round(Number(employee.base_amount ?? 0));
      const absent = countOf(employee.id, "absent");
      const absence =
        isPiece || base <= 0 ? 0 : Math.min(base, Math.round((base / STANDARD_WORK_DAYS) * absent));
      const allowances = employee.employee_allowances.map((item) => ({
        name: types.allowance.get(Number(item.allowance_type_id)) ?? "",
        amount: Math.round(Number(item.amount ?? 0)),
      }));
      const deductions = employee.employee_deductions.map((item) => ({
        name: types.deduction.get(Number(item.deduction_type_id)) ?? "",
        amount: Math.round(Number(item.amount ?? 0)),
      }));
      const allowancesTotal = allowances.reduce((sum, item) => sum + item.amount, 0);
      const deductionsTotal = deductions.reduce((sum, item) => sum + item.amount, 0);
      return {
        employeeId: Number(employee.id),
        employeeName: employee.name ?? "",
        employeeCode: employee.employee_code,
        baseAmount: base,
        pieceRateAmount: pieceAmount,
        allowancesTotal,
        deductionsTotal,
        absenceDeduction: absence,
        daysPresent: countOf(employee.id, "present") + countOf(employee.id, "late"),
        daysAbsent: absent,
        daysLeave: countOf(employee.id, "leave"),
        finalAmount: Math.max(0, base + pieceAmount + allowancesTotal - deductionsTotal - absence),
        breakdown: {
          salaryType: type?.name ?? null,
          isPieceRate: isPiece,
          cleaningCount,
          cleaningRate: Math.round(cleaningRate),
          consultationCount: consultCount,
          consultationRate: Math.round(consultRate),
          standardWorkDays: STANDARD_WORK_DAYS,
          allowances,
          deductions,
        },
      };
    });
  }

  private activeEmployees(tx: Prisma.TransactionClient | PrismaService, partnerId: string) {
    return tx.employees.findMany({
      where: { partner_id: partnerId, is_active: true },
      include: { employee_allowances: true, employee_deductions: true },
      orderBy: { name: "asc" },
    });
  }

  private periodDto(row: Prisma.payroll_periodsGetPayload<object>, partnerName: string | null) {
    return {
      id: Number(row.id),
      partnerId: row.partner_id,
      partnerName,
      month: row.month,
      status: row.status as "open" | "closed",
      employeeCount: row.employee_count,
      totalAmount: Number(row.total_amount),
      closedAt: row.closed_at?.toISOString() ?? null,
    };
  }

  /** Bảng lương một tháng: kỳ đã chốt thì trả ảnh chụp các phiếu, chưa chốt thì tính mới theo dữ liệu hiện tại */
  async report(query: z.infer<typeof payrollQuery>) {
    const month = query.month ?? currentMonth();
    const partner = await this.prisma.partners.findFirst({
      where: { id: query.partnerId, deleted_at: null },
      select: { name: true },
    });
    if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    const period = await this.prisma.payroll_periods.findUnique({
      where: { partner_id_month: { partner_id: query.partnerId, month } },
      include: { payroll_slips: { orderBy: { employee_name: "asc" } } },
    });
    if (period?.status === "closed") {
      return {
        month,
        status: "closed" as const,
        period: this.periodDto(period, partner.name),
        employeeCount: period.employee_count,
        totalAmount: Number(period.total_amount),
        slips: period.payroll_slips.map(slipDto),
      };
    }
    const figures = await this.figures(
      await this.activeEmployees(this.prisma, query.partnerId),
      month,
    );
    return {
      month,
      status: "open" as const,
      period: period ? this.periodDto(period, partner.name) : null,
      employeeCount: figures.length,
      totalAmount: figures.reduce((sum, item) => sum + item.finalAmount, 0),
      slips: figures.map((item, index) => ({
        id: -(index + 1),
        ...item,
        paidAt: null,
        paymentMethod: null,
      })),
    };
  }

  async periods(query: z.infer<typeof periodsQuery>) {
    const where: Prisma.payroll_periodsWhereInput = {
      ...(query.partnerId && { partner_id: query.partnerId }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.payroll_periods.findMany({
        where,
        orderBy: [{ month: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.payroll_periods.count({ where }),
    ]);
    const partners = await this.prisma.partners.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.partner_id))] } },
      select: { id: true, name: true },
    });
    const names = new Map(partners.map((partner) => [partner.id, partner.name]));
    return {
      items: rows.map((row) => this.periodDto(row, names.get(row.partner_id) ?? null)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Chốt kỳ: lưu ảnh chụp phiếu của mọi nhân viên đang hoạt động; không chốt tháng chưa bắt đầu */
  async close(user: AuthUser, body: z.infer<typeof closeBody>) {
    if (monthStart(body.month).getTime() > Date.now()) {
      throw apiError(422, "month_not_started", "Không chốt lương cho tháng chưa bắt đầu.");
    }
    const partner = await this.prisma.partners.findFirst({
      where: { id: body.partnerId, deleted_at: null },
      select: { id: true },
    });
    if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${`payroll:${body.partnerId}:${body.month}`}))`;
      const now = new Date();
      const period = await tx.payroll_periods.upsert({
        where: { partner_id_month: { partner_id: body.partnerId, month: body.month } },
        create: { partner_id: body.partnerId, month: body.month, status: "open" },
        update: {},
      });
      if (period.status === "closed") {
        throw apiError(409, "already_closed", "Kỳ lương này đã được chốt.");
      }
      await tx.payroll_slips.deleteMany({ where: { payroll_period_id: period.id } });
      const figures = await this.figures(
        await this.activeEmployees(tx, body.partnerId),
        body.month,
      );
      await tx.payroll_slips.createMany({
        data: figures.map((item) => ({
          payroll_period_id: period.id,
          employee_id: BigInt(item.employeeId),
          employee_name: item.employeeName,
          employee_code: item.employeeCode,
          base_amount: item.baseAmount,
          piece_rate_amount: item.pieceRateAmount,
          allowances_total: item.allowancesTotal,
          deductions_total: item.deductionsTotal,
          absence_deduction: item.absenceDeduction,
          days_present: item.daysPresent,
          days_absent: item.daysAbsent,
          days_leave: item.daysLeave,
          final_amount: item.finalAmount,
          breakdown: item.breakdown,
          created_at: now,
          updated_at: now,
        })),
      });
      await tx.payroll_periods.update({
        where: { id: period.id },
        data: {
          status: "closed",
          employee_count: figures.length,
          total_amount: figures.reduce((sum, item) => sum + item.finalAmount, 0),
          closed_at: now,
          closed_by: user.id,
          updated_at: now,
        },
      });
    });
    return this.report({ partnerId: body.partnerId, month: body.month });
  }

  /** Mở lại kỳ đã chốt để tính lại; không được khi đã có phiếu đã trả */
  async reopen(id: number) {
    const period = await this.prisma.payroll_periods.findUnique({ where: { id: BigInt(id) } });
    if (!period) throw apiError(404, "not_found", "Không tìm thấy kỳ lương.");
    if (period.status !== "closed") {
      throw apiError(409, "not_closed", "Kỳ lương này chưa được chốt.");
    }
    await this.prisma.$transaction(async (tx) => {
      const paid = await tx.payroll_slips.count({
        where: { payroll_period_id: period.id, paid_at: { not: null } },
      });
      if (paid > 0) {
        throw apiError(409, "slips_paid", "Đã có phiếu lương được trả, không mở lại kỳ này được.");
      }
      await tx.payroll_slips.deleteMany({ where: { payroll_period_id: period.id } });
      await tx.payroll_periods.update({
        where: { id: period.id },
        data: {
          status: "open",
          employee_count: 0,
          total_amount: 0,
          closed_at: null,
          closed_by: null,
          updated_at: new Date(),
        },
      });
    });
    return this.report({ partnerId: period.partner_id, month: period.month });
  }

  async pay(id: number, body: z.infer<typeof payBody>) {
    const now = new Date();
    const done = await this.prisma.payroll_slips.updateMany({
      where: { id: BigInt(id), paid_at: null },
      data: { paid_at: now, payment_method: body.method, updated_at: now },
    });
    if (done.count === 0) {
      const exists = await this.prisma.payroll_slips.count({ where: { id: BigInt(id) } });
      throw exists
        ? apiError(409, "already_paid", "Phiếu lương này đã được trả.")
        : apiError(404, "not_found", "Không tìm thấy phiếu lương.");
    }
    return { id };
  }
}
