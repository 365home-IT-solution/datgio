import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { PriceLogsService } from "../courts/price-logs.service.js";
import { openSpans, priceAt } from "./booking-pricing.js";
import { BookingsService, dateValue, vietnamNow } from "./bookings.service.js";
import { parseRanges, parseSheet, toBoardRule } from "./price-board-rules.js";
import type { BoardListQuery, BoardPresetUse, BoardSpec } from "./price-boards.schemas.js";
import {
  BOARD_PRESETS,
  boardedHourly,
  boardWeekdaysToMask,
  datesOverlap,
  maskToBoardWeekdays,
  winningBoard,
  weekdaysOverlap,
  type BoardRule,
  type BoardScope,
} from "./price-boards.js";

const DTO_INCLUDE = {
  court_price_board_targets: {
    include: {
      courts: { select: { id: true, name: true } },
      court_units: { select: { id: true, name: true, courts: { select: { name: true } } } },
    },
  },
} satisfies Prisma.court_price_boardsInclude;

type BoardDtoRow = Prisma.court_price_boardsGetPayload<{ include: typeof DTO_INCLUDE }>;

const dateText = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

/** Trạng thái hiển thị: tắt, hết hạn, chờ đến ngày bắt đầu hoặc đang chạy */
function stateOf(row: { is_active: boolean; start_date: Date | null; end_date: Date | null }) {
  if (!row.is_active) return "off" as const;
  const today = vietnamNow().date;
  if (row.end_date && dateText(row.end_date)! < today) return "expired" as const;
  if (row.start_date && dateText(row.start_date)! > today) return "waiting" as const;
  return "running" as const;
}

/** Cách điều chỉnh của bảng điều chỉnh; bảng ghi đè không điều chỉnh (lưu "+0 đồng") */
function adjustment(spec: BoardSpec): { type: "percentage" | "fixed"; value: number } {
  return spec.mode === "override"
    ? { type: "fixed", value: 0 }
    : { type: spec.type ?? "percentage", value: spec.value ?? 0 };
}

/** Tóm tắt cách điều chỉnh để ghi nhật ký: "+15%, ưu tiên 10, đang bật" hoặc "bộ giá riêng (3 khung giờ), ..." */
function describeSpec(spec: BoardSpec): string {
  if (spec.mode === "override") {
    const rows = spec.sheet?.rows.length ?? 0;
    return `ghi đè bằng bộ giá riêng (${rows} khung giờ), ưu tiên ${spec.priority}, ${spec.isActive ? "đang bật" : "đang tắt"}`;
  }
  const { type, value: amount } = adjustment(spec);
  const value = type === "percentage" ? `${amount}%` : `${amount.toLocaleString("vi-VN")}đ`;
  const sign = amount > 0 ? "+" : "";
  return `${sign}${value}, ưu tiên ${spec.priority}, ${spec.isActive ? "đang bật" : "đang tắt"}`;
}

/**
 * Bảng giá nâng cao (Price Board của 365sport, giai đoạn 2) cho admin: danh sách, tạo, sửa, xoá, nhân bản, mẫu có sẵn,
 * xem trước và kiểm tra trùng. Giá thật được tính lúc báo giá (xem `price-boards.ts`), nên bật, tắt hay sửa bảng có hiệu
 * lực ngay với đơn mới; đơn đã đặt giữ giá cũ.
 */
@Injectable()
export class PriceBoardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly priceLogs: PriceLogsService,
  ) {}

  /* ---------- Đọc ---------- */

  private async partnerNames(ids: string[]) {
    if (ids.length === 0) return new Map<string, string>();
    const partners = await this.prisma.partners.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(partners.map((partner) => [partner.id, partner.name]));
  }

  private toDto(row: BoardDtoRow, partners: Map<string, string>) {
    const rule = toBoardRule(row);
    return {
      id: rule.id,
      name: row.name,
      note: row.note,
      presetCode: row.preset_code,
      scope: rule.scope,
      partner: row.partner_id
        ? { id: row.partner_id, name: partners.get(row.partner_id) ?? "" }
        : null,
      courts: row.court_price_board_targets.flatMap((target) =>
        target.courts ? [{ id: Number(target.courts.id), name: target.courts.name }] : [],
      ),
      units: row.court_price_board_targets.flatMap((target) =>
        target.court_units
          ? [
              {
                id: Number(target.court_units.id),
                name: target.court_units.name,
                courtName: target.court_units.courts.name,
              },
            ]
          : [],
      ),
      startDate: rule.startDate,
      endDate: rule.endDate,
      weekdays: rule.weekdays,
      priority: rule.priority,
      isActive: row.is_active,
      mode: rule.mode,
      type: rule.type,
      value: rule.value,
      ranges: rule.ranges,
      sheet: rule.sheet,
      state: stateOf(row),
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  private async dtoById(id: bigint) {
    const row = await this.prisma.court_price_boards.findUnique({
      where: { id },
      include: DTO_INCLUDE,
    });
    if (!row) throw apiError(404, "price_board_not_found", "Không tìm thấy bảng giá.");
    return this.toDto(row, await this.partnerNames(row.partner_id ? [row.partner_id] : []));
  }

  async get(id: number) {
    return this.dtoById(BigInt(id));
  }

  async list(query: BoardListQuery) {
    const where: Prisma.court_price_boardsWhereInput = {
      ...(query.status === "active" && { is_active: true }),
      ...(query.status === "inactive" && { is_active: false }),
      ...(query.q && { name: { contains: query.q, mode: "insensitive" } }),
      ...(query.courtId && {
        court_price_board_targets: { some: { court_id: BigInt(query.courtId) } },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.court_price_boards.findMany({
        where,
        include: DTO_INCLUDE,
        orderBy: [{ priority: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_price_boards.count({ where }),
    ]);
    const partners = await this.partnerNames([
      ...new Set(rows.flatMap((row) => (row.partner_id ? [row.partner_id] : []))),
    ]);
    return {
      items: rows.map((row) => this.toDto(row, partners)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  presets() {
    return BOARD_PRESETS;
  }

  /* ---------- Kiểm tra ---------- */

  /** Phạm vi của bảng phải tồn tại: chi nhánh, sân chơi và đối tác được chọn đều có thật */
  private async assertTargets(spec: BoardSpec) {
    if (spec.scope === "courts") {
      const found = await this.prisma.courts.count({
        where: { id: { in: spec.courtIds.map(BigInt) }, deleted_at: null },
      });
      if (found !== new Set(spec.courtIds).size) {
        throw apiError(404, "court_not_found", "Có chi nhánh không tồn tại.");
      }
    } else if (spec.scope === "units") {
      const found = await this.prisma.court_units.count({
        where: { id: { in: spec.unitIds.map(BigInt) } },
      });
      if (found !== new Set(spec.unitIds).size) {
        throw apiError(404, "unit_not_found", "Có sân chơi không tồn tại.");
      }
    } else {
      const partner = await this.prisma.partners.findUnique({
        where: { id: spec.partnerId! },
        select: { id: true },
      });
      if (!partner) throw apiError(404, "partner_not_found", "Không tìm thấy đối tác.");
    }
  }

  /**
   * Bảng đang bật trùng với bảng này (giai đoạn 2): cùng độ ưu tiên VÀ cùng phạm vi, giao nhau về khoảng ngày, thứ và
   * đối tượng (cùng sân chơi, cùng chi nhánh hoặc cùng đối tác). Khác độ ưu tiên hoặc khác phạm vi thì không trùng vì
   * bảng thắng đã được quyết định theo thứ tự ưu tiên.
   */
  private async conflictsOf(spec: BoardSpec, excludeId?: bigint) {
    const others = await this.prisma.court_price_boards.findMany({
      where: {
        is_active: true,
        scope: spec.scope,
        priority: spec.priority,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      include: { court_price_board_targets: true },
    });
    const mine = {
      startDate: spec.startDate ?? null,
      endDate: spec.endDate ?? null,
      weekdays: spec.weekdays ?? null,
    };
    return others.filter((row) => {
      if (
        !datesOverlap(mine, {
          startDate: dateText(row.start_date),
          endDate: dateText(row.end_date),
        })
      ) {
        return false;
      }
      if (!weekdaysOverlap(mine.weekdays, maskToBoardWeekdays(row.weekdays))) return false;
      if (spec.scope === "partner") return row.partner_id === spec.partnerId;
      if (spec.scope === "courts") {
        return row.court_price_board_targets.some(
          (target) => target.court_id !== null && spec.courtIds.includes(Number(target.court_id)),
        );
      }
      return row.court_price_board_targets.some(
        (target) => target.unit_id !== null && spec.unitIds.includes(Number(target.unit_id)),
      );
    });
  }

  private async assertNoConflict(spec: BoardSpec, excludeId?: bigint) {
    if (!spec.isActive) return;
    const conflicts = await this.conflictsOf(spec, excludeId);
    if (conflicts.length > 0) {
      throw apiError(
        409,
        "price_board_conflict",
        `Trùng với bảng giá đang bật cùng độ ưu tiên và cùng phạm vi: ${conflicts
          .map((row) => `"${row.name}"`)
          .join(", ")}. Đổi độ ưu tiên, ngày hoặc thứ, hoặc tắt bảng kia.`,
        { conflicts: conflicts.map((row) => ({ id: Number(row.id), name: row.name })) },
      );
    }
  }

  /* ---------- Ghi ---------- */

  private data(spec: BoardSpec) {
    return {
      name: spec.name,
      note: spec.note ?? null,
      preset_code: spec.presetCode ?? null,
      scope: spec.scope,
      partner_id: spec.scope === "partner" ? (spec.partnerId ?? null) : null,
      start_date: spec.startDate ? dateValue(spec.startDate) : null,
      end_date: spec.endDate ? dateValue(spec.endDate) : null,
      weekdays: boardWeekdaysToMask(spec.weekdays),
      priority: spec.priority,
      is_active: spec.isActive,
      pricing_mode: spec.mode,
      adjustment_type: adjustment(spec).type,
      adjustment_value: adjustment(spec).value,
      // Chỉ bảng ghi đè mang bộ giá riêng; chuyển về điều chỉnh thì xoá bộ giá cũ
      sheet: spec.mode === "override" && spec.sheet ? spec.sheet : Prisma.DbNull,
      // Bỏ trống khoảng giờ thì lưu NULL (cũng xoá khoảng giờ cũ khi sửa)
      ranges: spec.ranges && spec.ranges.length > 0 ? spec.ranges : Prisma.DbNull,
    };
  }

  private targets(spec: BoardSpec) {
    if (spec.scope === "courts") {
      return [...new Set(spec.courtIds)].map((id) => ({ court_id: BigInt(id) }));
    }
    if (spec.scope === "units") {
      return [...new Set(spec.unitIds)].map((id) => ({ unit_id: BigInt(id) }));
    }
    return [];
  }

  async create(user: AuthUser, spec: BoardSpec) {
    await this.assertTargets(spec);
    await this.assertNoConflict(spec);
    const now = new Date();
    const created = await this.prisma.court_price_boards.create({
      data: {
        ...this.data(spec),
        created_by: user.id,
        created_at: now,
        updated_at: now,
        court_price_board_targets: { create: this.targets(spec) },
      },
      select: { id: true },
    });
    await this.logBoard(
      user.id,
      created.id,
      `Tạo bảng giá "${spec.name}" (${describeSpec(spec)}).`,
    );
    return this.dtoById(created.id);
  }

  /** Ghi nhật ký đổi giá cho thay đổi bảng giá nâng cao; lỗi ghi nhật ký không làm hỏng thao tác chính */
  private async logBoard(userId: string | null, boardId: bigint, note: string) {
    await this.priceLogs.record({ source: "board", boardId, note, userId }).catch(() => undefined);
  }

  async update(user: AuthUser, id: number, spec: BoardSpec) {
    const boardId = BigInt(id);
    const existing = await this.prisma.court_price_boards.findUnique({
      where: { id: boardId },
      select: { id: true },
    });
    if (!existing) throw apiError(404, "price_board_not_found", "Không tìm thấy bảng giá.");
    await this.assertTargets(spec);
    await this.assertNoConflict(spec, boardId);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.court_price_board_targets.deleteMany({ where: { board_id: boardId } }),
      this.prisma.court_price_boards.update({
        where: { id: boardId },
        data: {
          ...this.data(spec),
          updated_at: now,
          court_price_board_targets: { create: this.targets(spec) },
        },
      }),
    ]);
    await this.logBoard(
      user.id,
      boardId,
      `${spec.isActive ? "Cập nhật" : "Tắt hoặc cập nhật"} bảng giá "${spec.name}" (${describeSpec(spec)}).`,
    );
    return this.dtoById(boardId);
  }

  async remove(user: AuthUser, id: number) {
    const board = await this.prisma.court_price_boards.findUnique({
      where: { id: BigInt(id) },
      select: { name: true },
    });
    if (!board) throw apiError(404, "price_board_not_found", "Không tìm thấy bảng giá.");
    await this.prisma.court_price_boards.deleteMany({ where: { id: BigInt(id) } });
    await this.logBoard(user.id, BigInt(id), `Xoá bảng giá "${board.name}".`);
    return { id };
  }

  /** Nhân bản (như `V2::cloneBoard`): sao chép phạm vi và cách điều chỉnh, tên thêm "(copy)", mặc định tắt */
  async duplicate(user: AuthUser, id: number) {
    const row = await this.prisma.court_price_boards.findUnique({
      where: { id: BigInt(id) },
      include: { court_price_board_targets: true },
    });
    if (!row) throw apiError(404, "price_board_not_found", "Không tìm thấy bảng giá.");
    const now = new Date();
    const created = await this.prisma.court_price_boards.create({
      data: {
        name: `${row.name} (copy)`.slice(0, 255),
        note: row.note,
        preset_code: row.preset_code,
        scope: row.scope,
        partner_id: row.partner_id,
        start_date: row.start_date,
        end_date: row.end_date,
        weekdays: row.weekdays,
        priority: row.priority,
        is_active: false,
        pricing_mode: row.pricing_mode,
        adjustment_type: row.adjustment_type,
        adjustment_value: row.adjustment_value,
        ranges: parseRanges(row.ranges) ?? Prisma.DbNull,
        sheet: parseSheet(row.sheet) ?? Prisma.DbNull,
        created_by: user.id,
        created_at: now,
        updated_at: now,
        court_price_board_targets: {
          create: row.court_price_board_targets.map((target) => ({
            court_id: target.court_id,
            unit_id: target.unit_id,
          })),
        },
      },
      select: { id: true },
    });
    await this.logBoard(user.id, created.id, `Nhân bản bảng giá "${row.name}" (mặc định tắt).`);
    return this.dtoById(created.id);
  }

  /** Dùng mẫu có sẵn: sao chép một lần, mặc định tắt; mẫu bắt buộc ngày thì phải chọn cả hai ngày */
  async usePreset(user: AuthUser, code: string, body: BoardPresetUse) {
    const preset = BOARD_PRESETS.find((candidate) => candidate.code === code);
    if (!preset) throw apiError(404, "preset_not_found", "Không tìm thấy mẫu bảng giá.");
    if (preset.requiresDates && (!body.startDate || !body.endDate)) {
      throw apiError(
        400,
        "dates_required",
        `Mẫu "${preset.name}" bắt buộc chọn ngày bắt đầu và ngày kết thúc.`,
      );
    }
    const spec: BoardSpec = {
      name: body.name ?? preset.name,
      note: preset.description,
      scope: preset.scope,
      partnerId: body.partnerId,
      courtIds: body.courtIds,
      unitIds: body.unitIds,
      startDate: body.startDate ?? null,
      endDate: body.endDate ?? null,
      weekdays: preset.weekdays,
      priority: preset.priority,
      isActive: false,
      mode: "adjust",
      type: preset.type,
      value: preset.value,
      ranges: preset.ranges,
      presetCode: preset.code,
    };
    if (preset.scope === "partner" && !spec.partnerId) {
      throw apiError(400, "partner_required", "Chọn đối tác áp dụng mẫu này.");
    }
    if (preset.scope === "courts" && spec.courtIds.length === 0) {
      throw apiError(400, "court_required", "Chọn ít nhất một chi nhánh áp dụng mẫu này.");
    }
    return this.create(user, spec);
  }

  /* ---------- Xem trước ---------- */

  /** Các sân chơi đang bật mà bảng sẽ áp dụng (theo phạm vi) */
  private async unitsOf(spec: BoardSpec) {
    const unitWhere: Prisma.court_unitsWhereInput =
      spec.scope === "units"
        ? { id: { in: spec.unitIds.map(BigInt) } }
        : spec.scope === "courts"
          ? { court_id: { in: spec.courtIds.map(BigInt) } }
          : { courts: { partner_id: spec.partnerId } };
    return this.prisma.court_units.findMany({
      where: { ...unitWhere, is_active: true, courts: { deleted_at: null, is_active: true } },
      include: { courts: { select: { id: true, name: true, partner_id: true } } },
      orderBy: [{ court_id: "asc" }, { sort_order: "asc" }, { id: "asc" }],
      take: 300,
    });
  }

  /**
   * Xem trước (như `POST price-boards/preview` của 365sport, không lưu): với mỗi sân chơi bị ảnh hưởng, giá một giờ mẫu
   * trước và sau khi áp bảng, và trạng thái: applied (đang thắng và đã đến ngày), waiting (thắng nhưng chưa đến ngày),
   * overridden (bị bảng khác thắng), off (bảng đang tắt), unmatched (sân chơi chưa có bảng giá hoặc không có ngày mở cửa
   * phù hợp). Kèm các bảng đang bật bị trùng (cùng độ ưu tiên và cùng phạm vi). `boardId` là bảng đang sửa (bỏ khỏi so sánh).
   */
  async preview(spec: BoardSpec, boardId?: number) {
    await this.assertTargets(spec);
    const excludeId = boardId ? BigInt(boardId) : undefined;
    const candidate: BoardRule = {
      id: boardId ?? Number.MAX_SAFE_INTEGER,
      name: spec.name,
      scope: spec.scope as BoardScope,
      priority: spec.priority,
      startDate: spec.startDate ?? null,
      endDate: spec.endDate ?? null,
      weekdays:
        spec.weekdays && spec.weekdays.length > 0 && spec.weekdays.length < 7
          ? spec.weekdays
          : null,
      mode: spec.mode,
      type: adjustment(spec).type,
      value: adjustment(spec).value,
      ranges: spec.mode === "adjust" && spec.ranges && spec.ranges.length > 0 ? spec.ranges : null,
      sheet: spec.mode === "override" ? (spec.sheet ?? null) : null,
    };
    const units = await this.unitsOf(spec);
    const today = vietnamNow().date;
    const courtIds = [...new Set(units.map((unit) => unit.court_id))];
    const pricing = new Map(
      await Promise.all(
        courtIds.map(
          async (courtId) => [courtId, await this.bookings.pricingByUnit(courtId)] as const,
        ),
      ),
    );

    const items = units.map((unit) => {
      const base = { unitId: Number(unit.id), unitName: unit.name, courtName: unit.courts.name };
      const table = pricing.get(unit.court_id)?.units.get(unit.id)?.table ?? null;
      if (!table) return { ...base, state: "unmatched" as const };
      // Ngày mẫu: ngày đầu tiên từ hôm nay (hoặc từ ngày bắt đầu) mà bảng phủ và sân chơi có giờ mở cửa
      const from = candidate.startDate && candidate.startDate > today ? candidate.startDate : today;
      let sample: { date: string; minute: number } | null = null;
      for (let i = 0; i < 120 && !sample; i++) {
        const date = new Date(new Date(`${from}T00:00:00Z`).getTime() + i * 86_400_000)
          .toISOString()
          .slice(0, 10);
        if (candidate.endDate && date > candidate.endDate) break;
        // Bảng ghi đè: giờ mở cửa do bộ giá riêng quyết định; bảng điều chỉnh: giờ mở cửa của sân chơi
        const span = openSpans(
          candidate.mode === "override" ? { ...table, boards: [candidate] } : table,
          date,
        )[0];
        if (!span) continue;
        const covered = winningBoard([candidate], date);
        if (!covered) continue;
        // Giờ mẫu: giờ mở cửa đầu tiên mà bảng có điều chỉnh (khoảng giờ), nếu không có thì giờ mở cửa đầu tiên
        let minute = span.start;
        if (candidate.ranges) {
          const hit = candidate.ranges.find(
            (r) => r.endMinute > span.start && r.startMinute < span.end,
          );
          if (hit) minute = Math.max(hit.startMinute, span.start);
        }
        sample = { date, minute };
      }
      if (!sample) return { ...base, state: "unmatched" as const };

      const raw = priceAt({ ...table, boards: [] }, sample.date, sample.minute);
      // Bảng ghi đè có thể mở giờ mà bảng giá của sân không có (raw rỗng); bảng điều chỉnh thì cần giá gốc để điều chỉnh
      if (raw === null && candidate.mode === "adjust") {
        return { ...base, state: "unmatched" as const };
      }
      const others = (table.boards ?? []).filter((rule) => rule.id !== boardId);
      const winner = winningBoard([...others, candidate], sample.date);
      const state = !spec.isActive
        ? ("off" as const)
        : winner?.id === candidate.id
          ? sample.date > today
            ? ("waiting" as const)
            : ("applied" as const)
          : ("overridden" as const);
      return {
        ...base,
        state,
        sampleDate: sample.date,
        sampleMinute: sample.minute,
        basePrice: raw,
        adjustedPrice:
          candidate.mode === "override"
            ? priceAt({ ...table, boards: [candidate] }, sample.date, sample.minute)
            : boardedHourly(raw!, sample.minute, candidate),
        overriddenBy:
          state === "overridden" && winner ? { id: winner.id, name: winner.name } : null,
      };
    });

    const conflicts = spec.isActive ? await this.conflictsOf(spec, excludeId) : [];
    const summary = { applied: 0, waiting: 0, overridden: 0, off: 0, unmatched: 0 };
    for (const item of items) summary[item.state] += 1;
    return {
      units: items,
      conflicts: conflicts.map((row) => ({
        id: Number(row.id),
        name: row.name,
        priority: row.priority,
      })),
      summary,
    };
  }
}
