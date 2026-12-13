import { Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const auditQuery = z.object({
  module: z.string().trim().max(100).optional(),
  action: z.enum(["create", "update", "delete"]).optional(),
  userId: z.string().uuid().optional(),
  from: day.optional(),
  to: day.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type AuditQuery = z.infer<typeof auditQuery>;

/** Khoá không bao giờ ghi vào nhật ký (mật khẩu, token, mã bí mật) */
const SECRET_KEY = /pass|token|secret|otp|authorization|api[_-]?key/i;
const MAX_TEXT = 500;

/** Bỏ khoá nhạy cảm, cắt chuỗi dài và giới hạn độ sâu để dòng nhật ký gọn */
export function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}...` : value;
  }
  if (typeof value !== "object") return value;
  if (depth >= 4) return "...";
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => sanitize(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      SECRET_KEY.test(key) ? "***" : sanitize(item, depth + 1),
    ]),
  );
}

export type AuditEntry = {
  user: AuthUser;
  action: "create" | "update" | "delete";
  module: string;
  targetId: string | null;
  label: string | null;
  newValues: unknown;
  ip: string | null;
  userAgent: string | null;
};

/** Nhật ký thao tác của quản trị và nhân viên (bảng `audit_logs`, như `AuditLogger` của 365sport) */
@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Ghi một dòng; lỗi ghi nhật ký không bao giờ làm hỏng thao tác của người dùng */
  async record(entry: AuditEntry) {
    try {
      const account = await this.prisma.users.findUnique({
        where: { id: entry.user.id },
        select: { full_name: true, email: true },
      });
      const values = sanitize(entry.newValues);
      await this.prisma.audit_logs.create({
        data: {
          partner_id: entry.user.partnerId,
          user_id: entry.user.id,
          user_name: account?.full_name?.trim() || account?.email || "Không rõ",
          user_email: account?.email ?? "",
          performer_role: entry.user.roles[0] ?? entry.user.kind,
          action: entry.action,
          module: entry.module.slice(0, 100),
          target_id: entry.targetId?.slice(0, 50) ?? null,
          target_label: entry.label?.slice(0, 255) ?? null,
          new_values: values === null ? undefined : (values as Prisma.InputJsonValue),
          ip_address: entry.ip?.slice(0, 45) ?? null,
          user_agent: entry.userAgent,
        },
      });
    } catch (error) {
      this.logger.warn(`Không ghi được nhật ký thao tác: ${String(error)}`);
    }
  }

  async list(query: AuditQuery, partnerId: string | null = null) {
    const from = query.from ? new Date(`${query.from}T00:00:00+07:00`) : null;
    const to = query.to ? new Date(`${query.to}T00:00:00+07:00`) : null;
    const where: Prisma.audit_logsWhereInput = {
      ...(partnerId !== null && { partner_id: partnerId }),
      ...(query.module && { module: query.module }),
      ...(query.action && { action: query.action }),
      ...(query.userId && { user_id: query.userId }),
      ...((from || to) && {
        created_at: {
          ...(from && { gte: from }),
          ...(to && { lt: new Date(to.getTime() + 86_400_000) }),
        },
      }),
    };
    const [rows, total, modules] = await Promise.all([
      this.prisma.audit_logs.findMany({
        where,
        orderBy: { id: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.audit_logs.count({ where }),
      this.prisma.audit_logs.findMany({
        ...(partnerId !== null && { where: { partner_id: partnerId } }),
        distinct: ["module"],
        select: { module: true },
        orderBy: { module: "asc" },
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        userId: row.user_id,
        userName: row.user_name,
        userEmail: row.user_email,
        role: row.performer_role,
        action: row.action,
        module: row.module,
        targetId: row.target_id,
        targetLabel: row.target_label,
        oldValues: row.old_values,
        newValues: row.new_values,
        ip: row.ip_address,
        createdAt: row.created_at.toISOString(),
      })),
      total,
      page: query.page,
      limit: query.limit,
      modules: modules.map((row) => row.module),
    };
  }
}
