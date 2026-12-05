import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../rooms/values.js";

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .nullish()
    .transform((value) => value || null);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày có dạng YYYY-MM-DD.")
  .nullish()
  .transform((value) => value || null);
const amount = z.number().min(0).max(10_000_000_000);
const line = z.object({ typeId: zId, amount: amount.nullish().default(null) });

export const employeeQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  partnerId: z.string().uuid().optional(),
  departmentId: zId.optional(),
  positionId: zId.optional(),
  active: z.enum(["1", "0"]).optional(),
});

export const employeeBody = z.object({
  partnerId: z.string().uuid("Chọn đối tác."),
  name: z.string().trim().min(1, "Nhập họ tên.").max(255),
  phone: text(255),
  email: z
    .string()
    .trim()
    .email("Email không hợp lệ.")
    .max(255)
    .nullish()
    .or(z.literal(""))
    .transform((value) => value || null),
  employeeCode: text(255),
  attendanceCode: text(255),
  idNumber: text(255),
  dateOfBirth: date,
  gender: z.enum(["male", "female", "other"]).nullish().default(null),
  address: text(255),
  facebookUrl: text(255),
  hireDate: date,
  note: text(2000),
  departmentId: zId.nullish().default(null),
  positionId: zId.nullish().default(null),
  payBranchId: zId.nullish().default(null),
  worksAllBranches: z.boolean().default(false),
  branchIds: z.array(zId).max(100).default([]),
  salaryTypeId: zId.nullish().default(null),
  salaryTemplateId: zId.nullish().default(null),
  baseAmount: amount.nullish().default(null),
  allowances: z.array(line).max(50).default([]),
  deductions: z.array(line).max(50).default([]),
  isActive: z.boolean().default(true),
});

const FULL = {
  employee_allowances: true,
  employee_deductions: true,
  employee_branches: true,
} satisfies Prisma.employeesInclude;
type Full = Prisma.employeesGetPayload<{ include: typeof FULL }>;

const day = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
const money = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));
const toDate = (value: string | null) => (value ? new Date(`${value}T00:00:00Z`) : null);

const UNIQUE_LABEL: Record<string, string> = {
  employees_phone_unique: "Số điện thoại đã thuộc một nhân viên khác.",
  employees_email_unique: "Email đã thuộc một nhân viên khác.",
  employees_id_number_unique: "Số CCCD đã thuộc một nhân viên khác.",
  employees_attendance_code_unique: "Mã chấm công đã được dùng.",
  employees_partner_id_employee_code_unique: "Mã nhân viên đã được dùng trong đối tác này.",
};

/**
 * Nhân viên (như Employee của 365sport): hồ sơ, vị trí, chi nhánh làm việc, lương cơ bản cùng các khoản phụ cấp và khấu trừ.
 * Khoản theo phần trăm được quy ra tiền ngay lúc lưu (giá trị lưu là số tiền thật), nên đổi tỉ lệ của loại sau đó không làm
 * đổi lương của nhân viên đã lưu. Không xoá nhân viên: tắt hoạt động để giữ lịch sử chấm công và lương.
 */
@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  private async dtos(rows: Full[]) {
    const ids = (pick: (row: Full) => bigint | null) => [
      ...new Set(rows.map(pick).filter((id): id is bigint => id !== null)),
    ];
    const [departments, positions, types, templates, partners, branches] = await Promise.all([
      this.prisma.departments.findMany({ where: { id: { in: ids((r) => r.department_id) } } }),
      this.prisma.positions.findMany({ where: { id: { in: ids((r) => r.position_id) } } }),
      this.prisma.salary_types.findMany({ where: { id: { in: ids((r) => r.salary_type_id) } } }),
      this.prisma.salary_templates.findMany({
        where: { id: { in: ids((r) => r.salary_template_id) } },
      }),
      this.prisma.partners.findMany({
        where: { id: { in: rows.map((r) => r.partner_id).filter((id): id is string => !!id) } },
        select: { id: true, name: true },
      }),
      this.prisma.branches.findMany({
        where: { id: { in: ids((r) => r.pay_branch_id) } },
        select: { id: true, name: true },
      }),
    ]);
    const by = <T extends { id: bigint | string; name: string }>(list: T[]) =>
      new Map(list.map((item) => [String(item.id), item.name]));
    const dep = by(departments);
    const pos = by(positions);
    const typ = by(types);
    const tpl = by(templates);
    const par = by(partners);
    const bra = by(branches);
    return rows.map((row) => ({
      id: Number(row.id),
      partnerId: row.partner_id,
      partnerName: row.partner_id ? (par.get(row.partner_id) ?? null) : null,
      employeeCode: row.employee_code,
      attendanceCode: row.attendance_code,
      name: row.name ?? "",
      phone: row.phone,
      email: row.email,
      idNumber: row.id_number,
      dateOfBirth: day(row.date_of_birth),
      gender: row.gender,
      address: row.address,
      facebookUrl: row.facebook_url,
      hireDate: day(row.hire_date),
      note: row.note,
      departmentId: row.department_id === null ? null : Number(row.department_id),
      departmentName: row.department_id ? (dep.get(String(row.department_id)) ?? null) : null,
      positionId: row.position_id === null ? null : Number(row.position_id),
      positionName: row.position_id ? (pos.get(String(row.position_id)) ?? null) : null,
      payBranchId: row.pay_branch_id === null ? null : Number(row.pay_branch_id),
      payBranchName: row.pay_branch_id ? (bra.get(String(row.pay_branch_id)) ?? null) : null,
      worksAllBranches: row.works_all_branches,
      branchIds: row.employee_branches
        .map((item) => item.branch_id)
        .filter((id): id is bigint => id !== null)
        .map(Number),
      salaryTypeId: row.salary_type_id === null ? null : Number(row.salary_type_id),
      salaryTypeName: row.salary_type_id ? (typ.get(String(row.salary_type_id)) ?? null) : null,
      salaryTemplateId: row.salary_template_id === null ? null : Number(row.salary_template_id),
      salaryTemplateName: row.salary_template_id
        ? (tpl.get(String(row.salary_template_id)) ?? null)
        : null,
      baseAmount: money(row.base_amount),
      allowances: row.employee_allowances.map((item) => ({
        typeId: Number(item.allowance_type_id),
        amount: money(item.amount) ?? 0,
      })),
      deductions: row.employee_deductions.map((item) => ({
        typeId: Number(item.deduction_type_id),
        amount: money(item.amount) ?? 0,
      })),
      isActive: row.is_active,
      createdAt: row.created_at?.toISOString() ?? null,
    }));
  }

  async list(query: z.infer<typeof employeeQuery>) {
    const where: Prisma.employeesWhereInput = {
      ...(query.partnerId && { partner_id: query.partnerId }),
      ...(query.departmentId && { department_id: BigInt(query.departmentId) }),
      ...(query.positionId && { position_id: BigInt(query.positionId) }),
      ...(query.active && { is_active: query.active === "1" }),
      ...(query.q && {
        OR: [
          { name: { contains: query.q, mode: "insensitive" } },
          { phone: { contains: query.q } },
          { employee_code: { contains: query.q, mode: "insensitive" } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.employees.findMany({
        where,
        include: FULL,
        orderBy: [{ is_active: "desc" }, { name: "asc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.employees.count({ where }),
    ]);
    return { items: await this.dtos(rows), total, page: query.page, limit: query.limit };
  }

  private async one(id: number) {
    const row = await this.prisma.employees.findUnique({
      where: { id: BigInt(id) },
      include: FULL,
    });
    if (!row) throw apiError(404, "employee_not_found", "Không tìm thấy nhân viên.");
    return row;
  }

  async get(id: number) {
    return (await this.dtos([await this.one(id)]))[0];
  }

  /** Số tiền thật của từng khoản: ghi tay thì giữ, không thì lấy mặc định của loại (loại % tính theo lương cơ bản) */
  private async resolveLines(
    kind: "allowance" | "deduction",
    items: z.infer<typeof line>[],
    base: number,
  ) {
    if (!items.length) return [];
    const unique = [...new Map(items.map((item) => [item.typeId, item])).values()];
    const where = { id: { in: unique.map((item) => BigInt(item.typeId)) } };
    const types =
      kind === "allowance"
        ? await this.prisma.allowance_types.findMany({ where })
        : await this.prisma.deduction_types.findMany({ where });
    if (types.length !== unique.length) {
      throw apiError(422, "type_not_found", "Có loại phụ cấp hoặc khấu trừ không còn tồn tại.");
    }
    const byId = new Map(types.map((type) => [Number(type.id), type]));
    return unique.map((item) => {
      const type = byId.get(item.typeId)!;
      const fallback =
        type.calc_type === "percentage"
          ? Math.round((base * Number(type.default_amount)) / 100)
          : Number(type.default_amount);
      return { typeId: BigInt(item.typeId), amount: item.amount ?? fallback };
    });
  }

  private async assertRefs(body: z.infer<typeof employeeBody>) {
    const partner = await this.prisma.partners.count({
      where: { id: body.partnerId, deleted_at: null },
    });
    if (!partner) throw apiError(422, "partner_not_found", "Không tìm thấy đối tác đã chọn.");
    const check = async (label: string, count: number, expected: number) => {
      if (count !== expected) throw apiError(422, "ref_not_found", `${label} không tồn tại.`);
    };
    const one = (id: number | null) => (id ? 1 : 0);
    await Promise.all([
      check(
        "Phòng ban",
        body.departmentId
          ? await this.prisma.departments.count({ where: { id: BigInt(body.departmentId) } })
          : 0,
        one(body.departmentId),
      ),
      check(
        "Chức vụ",
        body.positionId
          ? await this.prisma.positions.count({ where: { id: BigInt(body.positionId) } })
          : 0,
        one(body.positionId),
      ),
      check(
        "Loại lương",
        body.salaryTypeId
          ? await this.prisma.salary_types.count({ where: { id: BigInt(body.salaryTypeId) } })
          : 0,
        one(body.salaryTypeId),
      ),
      check(
        "Mẫu lương",
        body.salaryTemplateId
          ? await this.prisma.salary_templates.count({
              where: { id: BigInt(body.salaryTemplateId) },
            })
          : 0,
        one(body.salaryTemplateId),
      ),
    ]);
    const branchIds = [
      ...new Set([...body.branchIds, ...(body.payBranchId ? [body.payBranchId] : [])]),
    ];
    if (branchIds.length) {
      const branches = await this.prisma.branches.count({
        where: { id: { in: branchIds.map((id) => BigInt(id)) }, deleted_at: null },
      });
      if (branches !== branchIds.length) {
        throw apiError(422, "branch_not_found", "Có chi nhánh không còn tồn tại.");
      }
    }
  }

  private unique(error: unknown): never {
    const e = error as { code?: string; meta?: { target?: unknown } };
    if (e.code === "P2002") {
      const target = String(e.meta?.target ?? "");
      const key = Object.keys(UNIQUE_LABEL).find((name) => target.includes(name));
      throw apiError(422, "employee_duplicate", key ? UNIQUE_LABEL[key]! : "Thông tin bị trùng.");
    }
    throw error;
  }

  private async nextCode(partnerId: string) {
    const rows = await this.prisma.employees.findMany({
      where: { partner_id: partnerId, employee_code: { startsWith: "NV" } },
      select: { employee_code: true },
    });
    const max = rows.reduce((top, row) => {
      const n = Number(row.employee_code?.slice(2));
      return Number.isFinite(n) && n > top ? n : top;
    }, 0);
    return `NV${String(max + 1).padStart(4, "0")}`;
  }

  private async write(user: AuthUser, id: number | null, body: z.infer<typeof employeeBody>) {
    await this.assertRefs(body);
    const base = body.baseAmount ?? 0;
    const [allowances, deductions] = await Promise.all([
      this.resolveLines("allowance", body.allowances, base),
      this.resolveLines("deduction", body.deductions, base),
    ]);
    const now = new Date();
    const branchIds = [...new Set(body.branchIds)];
    const data = {
      partner_id: body.partnerId,
      name: body.name,
      phone: body.phone,
      email: body.email,
      attendance_code: body.attendanceCode,
      id_number: body.idNumber,
      date_of_birth: toDate(body.dateOfBirth),
      gender: body.gender,
      address: body.address,
      facebook_url: body.facebookUrl,
      hire_date: toDate(body.hireDate),
      note: body.note,
      department_id: body.departmentId ? BigInt(body.departmentId) : null,
      position_id: body.positionId ? BigInt(body.positionId) : null,
      pay_branch_id: body.payBranchId ? BigInt(body.payBranchId) : null,
      works_all_branches: body.worksAllBranches,
      salary_type_id: body.salaryTypeId ? BigInt(body.salaryTypeId) : null,
      salary_template_id: body.salaryTemplateId ? BigInt(body.salaryTemplateId) : null,
      base_amount: body.baseAmount,
      has_allowances: allowances.length > 0,
      has_deductions: deductions.length > 0,
      is_active: body.isActive,
      updated_at: now,
    };
    const employeeId = await this.prisma
      .$transaction(async (tx) => {
        let target: bigint;
        if (id === null) {
          const code = body.employeeCode ?? (await this.nextCode(body.partnerId));
          target = (
            await tx.employees.create({
              data: { ...data, employee_code: code, created_by: user.id, created_at: now },
            })
          ).id;
        } else {
          const found = await tx.employees.findUnique({ where: { id: BigInt(id) } });
          if (!found) throw apiError(404, "employee_not_found", "Không tìm thấy nhân viên.");
          target = found.id;
          await tx.employees.update({
            where: { id: target },
            data: { ...data, ...(body.employeeCode && { employee_code: body.employeeCode }) },
          });
          await tx.employee_allowances.deleteMany({ where: { employee_id: target } });
          await tx.employee_deductions.deleteMany({ where: { employee_id: target } });
          await tx.employee_branches.deleteMany({ where: { employee_id: target } });
        }
        await tx.employee_allowances.createMany({
          data: allowances.map((item) => ({
            employee_id: target,
            allowance_type_id: item.typeId,
            amount: item.amount,
            created_at: now,
            updated_at: now,
          })),
        });
        await tx.employee_deductions.createMany({
          data: deductions.map((item) => ({
            employee_id: target,
            deduction_type_id: item.typeId,
            amount: item.amount,
            created_at: now,
            updated_at: now,
          })),
        });
        await tx.employee_branches.createMany({
          data: branchIds.map((branchId) => ({
            employee_id: target,
            branch_id: BigInt(branchId),
            created_at: now,
            updated_at: now,
          })),
        });
        return target;
      })
      .catch((error: unknown) => this.unique(error));
    return this.get(Number(employeeId));
  }

  create(user: AuthUser, body: z.infer<typeof employeeBody>) {
    return this.write(user, null, body);
  }

  update(user: AuthUser, id: number, body: z.infer<typeof employeeBody>) {
    return this.write(user, id, body);
  }

  /** Chi nhánh của một đối tác để chọn nơi làm việc */
  async branchOptions(partnerId: string) {
    const rows = await this.prisma.branches.findMany({
      where: { partner_id: partnerId, deleted_at: null },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({ id: Number(row.id), name: row.name }));
  }
}
