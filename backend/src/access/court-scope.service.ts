import { Injectable } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { CourtScope } from "./court-scope.js";

const TTL_MS = 30_000;

export const scopeBody = z.object({
  /** Rỗng là xem được mọi cơ sở */
  courtIds: z.array(z.number().int().positive()).max(500),
  onlyOwnBookings: z.boolean(),
});

/**
 * Phạm vi dữ liệu của nhân viên (như UserBranchPermission và DataScope của 365sport): cơ sở được xem và có chỉ xem đơn do
 * chính mình tạo hay không. Chỉ áp cho tài khoản admin có vai trò hạn chế; vai trò toàn quyền luôn thấy tất cả.
 */
@Injectable()
export class CourtScopeService {
  private readonly cache = new Map<string, { at: number; scope: CourtScope }>();

  constructor(private readonly prisma: PrismaService) {}

  clear() {
    this.cache.clear();
  }

  async of(user: Pick<AuthUser, "id">): Promise<CourtScope> {
    const hit = this.cache.get(user.id);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.scope;
    const [rows, own] = await Promise.all([
      this.prisma.staff_court_access.findMany({
        where: { user_id: user.id },
        select: { court_id: true },
      }),
      this.prisma.staff_data_scopes.findUnique({ where: { user_id: user.id } }),
    ]);
    const scope: CourtScope = {
      courtIds: rows.length > 0 ? rows.map((row) => row.court_id) : null,
      ownOnly: own?.only_own_bookings ? user.id : null,
    };
    this.cache.set(user.id, { at: Date.now(), scope });
    return scope;
  }

  /**
   * Phạm vi của tài khoản đối tác: chỉ các sân của đối tác đó (chưa có sân thì không thấy gì). Nhân viên đối tác
   * (`staffId`) còn bị thu hẹp theo cơ sở và cờ "chỉ xem đơn của mình" mà chủ đã gán.
   */
  async ofPartner(partnerId: string, staffId: string | null = null): Promise<CourtScope> {
    const key = `partner:${partnerId}:${staffId ?? ""}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.scope;
    const rows = await this.prisma.courts.findMany({
      where: { partner_id: partnerId, deleted_at: null },
      select: { id: true },
    });
    let courtIds = rows.map((row) => row.id);
    let ownOnly: string | null = null;
    if (staffId) {
      const [access, own] = await Promise.all([
        this.prisma.staff_court_access.findMany({
          where: { user_id: staffId },
          select: { court_id: true },
        }),
        this.prisma.staff_data_scopes.findUnique({ where: { user_id: staffId } }),
      ]);
      if (access.length > 0) {
        const allowed = new Set(access.map((row) => row.court_id));
        courtIds = courtIds.filter((id) => allowed.has(id));
      }
      ownOnly = own?.only_own_bookings ? staffId : null;
    }
    const scope: CourtScope = { courtIds, ownOnly, partnerId };
    this.cache.set(key, { at: Date.now(), scope });
    return scope;
  }

  async view(userId: string, actor?: AuthUser) {
    await this.assertStaff(userId, actor);
    const [rows, own] = await Promise.all([
      this.prisma.staff_court_access.findMany({
        where: { user_id: userId },
        select: { court_id: true },
      }),
      this.prisma.staff_data_scopes.findUnique({ where: { user_id: userId } }),
    ]);
    return {
      courtIds: rows.map((row) => Number(row.court_id)).sort((a, b) => a - b),
      onlyOwnBookings: own?.only_own_bookings ?? false,
    };
  }

  /** Nhân viên phải thuộc cùng phía với người gọi: admin → nhân viên không thuộc đối tác; đối tác → nhân viên của đối tác đó */
  private async assertStaff(userId: string, actor?: AuthUser) {
    const partnerId = actor?.kind === "partner" ? (actor.partnerId ?? "none") : null;
    const user = await this.prisma.users.findFirst({
      where: { id: userId, deleted_at: null, partner_id: partnerId },
      select: { id: true },
    });
    if (!user) throw apiError(404, "user_not_found", "Không tìm thấy nhân viên.");
    if (partnerId !== null && actor?.roles.some((name) => name.startsWith("p:"))) {
      throw apiError(403, "forbidden", "Chỉ chủ đối tác mới đổi phạm vi nhân viên.");
    }
  }

  async save(actor: AuthUser, userId: string, body: z.infer<typeof scopeBody>) {
    await this.assertStaff(userId, actor);
    const ids = [...new Set(body.courtIds)];
    if (ids.length > 0) {
      const found = await this.prisma.courts.count({
        where: {
          id: { in: ids.map(BigInt) },
          deleted_at: null,
          // Chủ đối tác chỉ gán được sân của chính đối tác
          ...(actor.kind === "partner" && { partner_id: actor.partnerId ?? "none" }),
        },
      });
      if (found !== ids.length) throw apiError(400, "court_not_found", "Có cơ sở không tồn tại.");
    }
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.staff_court_access.deleteMany({ where: { user_id: userId } }),
      this.prisma.staff_court_access.createMany({
        data: ids.map((id) => ({ user_id: userId, court_id: BigInt(id), created_by: actor.id })),
      }),
      this.prisma.staff_data_scopes.upsert({
        where: { user_id: userId },
        create: { user_id: userId, only_own_bookings: body.onlyOwnBookings, updated_at: now },
        update: { only_own_bookings: body.onlyOwnBookings, updated_at: now },
      }),
    ]);
    this.clear();
    return this.view(userId, actor);
  }

  /** Số cơ sở được gán và cờ chỉ xem đơn của mình, cho từng nhân viên ở danh sách */
  async summaries(userIds: string[]) {
    const [rows, owns] = await Promise.all([
      this.prisma.staff_court_access.groupBy({
        by: ["user_id"],
        where: { user_id: { in: userIds } },
        _count: { _all: true },
      }),
      this.prisma.staff_data_scopes.findMany({
        where: { user_id: { in: userIds }, only_own_bookings: true },
        select: { user_id: true },
      }),
    ]);
    return new Map(
      userIds.map((id) => [
        id,
        {
          courtCount: rows.find((row) => row.user_id === id)?._count._all ?? 0,
          onlyOwnBookings: owns.some((row) => row.user_id === id),
        },
      ]),
    );
  }

  /* ---------------- Kiểm tra truy cập theo mã ---------------- */

  assertCourt(scope: CourtScope, courtId: bigint | number) {
    if (scope.courtIds !== null && !scope.courtIds.includes(BigInt(courtId))) {
      throw apiError(403, "court_scope", "Bạn chưa được phân quyền cơ sở này.");
    }
  }

  async assertBooking(scope: CourtScope, bookingId: number) {
    const booking = await this.prisma.court_bookings.findUnique({
      where: { id: BigInt(bookingId) },
      select: { court_id: true, created_by: true },
    });
    if (!booking) return; // không có thì để nghiệp vụ báo 404
    this.assertCourt(scope, booking.court_id);
    if (scope.ownOnly !== null && booking.created_by !== scope.ownOnly) {
      throw apiError(403, "booking_scope", "Bạn chỉ được xem đơn do chính mình tạo.");
    }
  }

  async assertCamera(scope: CourtScope, cameraId: number) {
    const camera = await this.prisma.court_cameras.findUnique({
      where: { id: BigInt(cameraId) },
      select: { court_id: true },
    });
    if (camera) this.assertCourt(scope, camera.court_id);
  }

  async assertUnit(scope: CourtScope, unitId: number) {
    const unit = await this.prisma.court_units.findUnique({
      where: { id: BigInt(unitId) },
      select: { court_id: true },
    });
    if (unit) this.assertCourt(scope, unit.court_id);
  }
}
