import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { BlockBody, BlockListQuery } from "./bookings.schemas.js";
import { vietnamNow } from "./bookings.service.js";

const dateValue = (text: string) => new Date(`${text}T00:00:00Z`);
const dayText = (value: Date) => value.toISOString().slice(0, 10);

const BLOCK_INCLUDE = {
  courts: { select: { id: true, name: true } },
  court_units: { select: { id: true, name: true } },
} satisfies Prisma.court_slot_blocksInclude;

type BlockWithNames = Prisma.court_slot_blocksGetPayload<{ include: typeof BLOCK_INCLUDE }>;

const toDto = (row: BlockWithNames) => ({
  id: Number(row.id),
  courtId: Number(row.court_id),
  courtName: row.courts.name,
  /** Rỗng = mọi sân chơi của cơ sở */
  unitId: row.unit_id === null ? null : Number(row.unit_id),
  unitName: row.court_units?.name ?? null,
  dateFrom: dayText(row.date_from),
  dateTo: dayText(row.date_to),
  startMinute: row.start_minute,
  endMinute: row.end_minute,
  reason: row.reason,
  createdAt: row.created_at?.toISOString() ?? null,
});

/** Khoá khung giờ / đóng sân tạm (bảo trì) do admin đặt; đặt và giữ chỗ kiểm tra khoá ở `BookingsService` */
@Injectable()
export class CourtBlocksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Các khoá còn hiệu lực (ngày kết thúc từ hôm nay), gần nhất trước */
  async list(query: BlockListQuery) {
    const today = vietnamNow().date;
    const rows = await this.prisma.court_slot_blocks.findMany({
      where: {
        date_to: { gte: dateValue(today) },
        ...(query.courtId && { court_id: BigInt(query.courtId) }),
      },
      include: BLOCK_INCLUDE,
      orderBy: [{ date_from: "asc" }, { id: "asc" }],
      take: 200,
    });
    return { items: rows.map(toDto) };
  }

  /**
   * Khoá một khoảng giờ của một sân chơi (hoặc mọi sân chơi của cơ sở). Đơn đã đặt trong khoảng này không bị đụng
   * tới; trả `affectedBookings` là số đơn đang hoạt động nằm trong khoảng khoá để nhân viên liên hệ khách.
   */
  async create(user: AuthUser, body: BlockBody) {
    const courtId = BigInt(body.courtId);
    const court = await this.prisma.courts.findUnique({
      where: { id: courtId },
      select: { id: true },
    });
    if (!court) throw apiError(404, "court_not_found", "Không tìm thấy sân.");
    if (body.unitId) {
      const unit = await this.prisma.court_units.findFirst({
        where: { id: BigInt(body.unitId), court_id: courtId },
        select: { id: true },
      });
      if (!unit) throw apiError(404, "unit_not_found", "Sân chơi không thuộc cơ sở này.");
    }
    if (body.dateTo < vietnamNow().date) {
      throw apiError(400, "block_in_past", "Khoảng ngày đã qua, không cần khoá.");
    }

    const affected = await this.prisma.court_booking_slots.findMany({
      where: {
        status: "active",
        slot_date: { gte: dateValue(body.dateFrom), lte: dateValue(body.dateTo) },
        start_minute: { lt: body.endMinute },
        end_minute: { gt: body.startMinute },
        ...(body.unitId
          ? { unit_id: BigInt(body.unitId) }
          : { court_units: { court_id: courtId } }),
        court_bookings: { status: { in: ["pending", "confirmed"] } },
      },
      select: { booking_id: true },
    });

    const now = new Date();
    const row = await this.prisma.court_slot_blocks.create({
      data: {
        court_id: courtId,
        unit_id: body.unitId ? BigInt(body.unitId) : null,
        date_from: dateValue(body.dateFrom),
        date_to: dateValue(body.dateTo),
        start_minute: body.startMinute,
        end_minute: body.endMinute,
        reason: body.reason ?? null,
        blocked_by: user.id,
        created_at: now,
        updated_at: now,
      },
      include: BLOCK_INCLUDE,
    });
    return {
      ...toDto(row),
      affectedBookings: new Set(affected.map((slot) => slot.booking_id)).size,
    };
  }

  /** Mở lại: xoá khoá (khung giờ đặt được ngay) */
  async remove(id: number) {
    const result = await this.prisma.court_slot_blocks.deleteMany({ where: { id: BigInt(id) } });
    if (result.count === 0) throw apiError(404, "not_found", "Không tìm thấy khoá khung giờ.");
    return { ok: true };
  }
}
