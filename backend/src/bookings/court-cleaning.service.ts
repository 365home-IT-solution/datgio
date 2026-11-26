import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";

export type CleaningStatus = "dirty" | "clean";

export type CleaningUnitDto = {
  unitId: number;
  unitName: string;
  courtId: number;
  courtName: string;
  status: CleaningStatus;
  /** Lúc được đánh dấu cần dọn gần nhất */
  markedAt: string | null;
  cleanedAt: string | null;
  /** Mã nhân viên xác nhận đã dọn, hoặc `system` */
  cleanedBy: string | null;
};

/**
 * Vệ sinh và dọn sân (như `RoomHousekeeping` của 365sport): sân chơi tự được đánh dấu cần dọn khi đơn trả sân (xem
 * `BookingsService.markUnitsDirty`); nhân viên xác nhận đã dọn hoặc tự đánh dấu cần dọn.
 */
@Injectable()
export class CourtCleaningService {
  constructor(private readonly prisma: PrismaService) {}

  /** Sân chơi đang bật theo trạng thái dọn (`dirty` mặc định: chỉ sân cần dọn), kèm số sân cần dọn */
  async list(status: "dirty" | "all", courtId?: number) {
    const base = {
      is_active: true,
      ...(courtId && { court_id: BigInt(courtId) }),
    };
    const [rows, dirty] = await Promise.all([
      this.prisma.court_units.findMany({
        where: { ...base, ...(status === "dirty" && { cleaning_status: "dirty" }) },
        include: { courts: { select: { id: true, name: true } } },
        orderBy: [{ cleaning_status: "desc" }, { cleaning_marked_at: "asc" }, { id: "asc" }],
        take: 200,
      }),
      this.prisma.court_units.count({ where: { ...base, cleaning_status: "dirty" } }),
    ]);
    return {
      items: rows.map((row): CleaningUnitDto => ({
        unitId: Number(row.id),
        unitName: row.name,
        courtId: Number(row.courts.id),
        courtName: row.courts.name,
        status: row.cleaning_status === "dirty" ? "dirty" : "clean",
        markedAt: row.cleaning_marked_at?.toISOString() ?? null,
        cleanedAt: row.cleaned_at?.toISOString() ?? null,
        cleanedBy: row.cleaned_by,
      })),
      dirty,
    };
  }

  /** Nhân viên xác nhận đã dọn xong; sân đã sạch thì không làm gì (không báo lỗi) */
  async markClean(user: AuthUser, unitId: number) {
    const now = new Date();
    const done = await this.prisma.court_units.updateMany({
      where: { id: BigInt(unitId), cleaning_status: "dirty" },
      data: { cleaning_status: "clean", cleaned_at: now, cleaned_by: user.id, updated_at: now },
    });
    if (done.count === 0) await this.assertExists(unitId);
    return { unitId, status: "clean" as const };
  }

  /** Nhân viên tự đánh dấu cần dọn (vd sau sự cố giữa buổi) */
  async markDirty(unitId: number) {
    const now = new Date();
    const done = await this.prisma.court_units.updateMany({
      where: { id: BigInt(unitId), cleaning_status: "clean" },
      data: { cleaning_status: "dirty", cleaning_marked_at: now, updated_at: now },
    });
    if (done.count === 0) await this.assertExists(unitId);
    return { unitId, status: "dirty" as const };
  }

  private async assertExists(unitId: number) {
    const unit = await this.prisma.court_units.findUnique({
      where: { id: BigInt(unitId) },
      select: { id: true },
    });
    if (!unit) throw apiError(404, "unit_not_found", "Không tìm thấy sân chơi.");
  }
}
