import { Injectable } from "@nestjs/common";
import { allowedCourtIds } from "../access/court-scope.js";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ensureTimeSlot, unitSlotsSchema } from "../courts/court-slots.js";
import { PriceLogsService } from "../courts/price-logs.service.js";
import { slotsOn } from "./booking-pricing.js";
import { BookingsService, dateValue, vietnamNow } from "./bookings.service.js";
import { parseSlotIds, toBoardRule } from "./price-board-rules.js";
import type {
  BoardFromTemplate,
  BoardListQuery,
  BoardPresetUse,
  BoardSpec,
} from "./price-boards.schemas.js";
import {
  BOARD_PRESETS,
  boardedPrice,
  boardCoversSlot,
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
  court_price_board_prices: true,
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

/** Tóm tắt cách điều chỉnh để ghi nhật ký: "+15%, ưu tiên 10, đang bật" */
function describeSpec(spec: BoardSpec): string {
  const value =
    spec.type === "percentage" ? `${spec.value}%` : `${spec.value.toLocaleString("vi-VN")}đ`;
  const sign = spec.value > 0 ? "+" : "";
  const slots =
    spec.timeslotIds && spec.timeslotIds.length > 0 ? `, ${spec.timeslotIds.length} khung giờ` : "";
  return `${sign}${value}${slots}, ưu tiên ${spec.priority}, ${spec.isActive ? "đang bật" : "đang tắt"}`;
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

  /* ---------- Phạm vi theo sân (đối tác và nhân viên bị giới hạn cơ sở) ---------- */

  /** Đối tác có MỌI sân nằm trong `ids` (bảng giá phạm vi đối tác chỉ thuộc về người quản lý trọn đối tác đó) */
  private async partnersFullyIn(ids: bigint[]): Promise<string[]> {
    const mine = await this.prisma.courts.findMany({
      where: { id: { in: ids }, deleted_at: null, partner_id: { not: null } },
      select: { partner_id: true },
      distinct: ["partner_id"],
    });
    const result: string[] = [];
    for (const { partner_id } of mine) {
      const outside = await this.prisma.courts.count({
        where: { partner_id, deleted_at: null, id: { notIn: ids } },
      });
      if (outside === 0 && partner_id) result.push(partner_id);
    }
    return result;
  }

  /** Bảng giá mới hoặc sửa chỉ được nhắm vào sân của mình */
  private async assertSpecInScope(spec: BoardSpec) {
    const ids = allowedCourtIds();
    if (!ids) return;
    const deny = () =>
      apiError(403, "court_scope", "Bạn chỉ quản lý được bảng giá của cơ sở được phân quyền.");
    if (spec.scope === "courts") {
      if (!spec.courtIds.every((id) => ids.includes(BigInt(id)))) throw deny();
    } else if (spec.scope === "units") {
      const units = await this.prisma.court_units.findMany({
        where: { id: { in: spec.unitIds.map(BigInt) } },
        select: { court_id: true },
      });
      if (!units.every((unit) => ids.includes(unit.court_id))) throw deny();
    } else if (!spec.partnerId || !(await this.partnersFullyIn(ids)).includes(spec.partnerId)) {
      throw deny();
    }
  }

  /** Bảng giá ngoài phạm vi coi như không tồn tại (không lộ bảng của đối tác khác) */
  private async assertVisible(id: bigint) {
    const ids = allowedCourtIds();
    if (!ids) return;
    const row = await this.prisma.court_price_boards.findUnique({
      where: { id },
      include: {
        court_price_board_targets: { include: { court_units: { select: { court_id: true } } } },
      },
    });
    const targets = row?.court_price_board_targets ?? [];
    const visible =
      row !== null &&
      (row.scope === "partner"
        ? Boolean(row.partner_id) && (await this.partnersFullyIn(ids)).includes(row.partner_id!)
        : targets.length > 0 &&
          targets.every((target) => {
            const courtId = target.court_id ?? target.court_units?.court_id;
            return courtId !== null && courtId !== undefined && ids.includes(courtId);
          }));
    if (!visible) throw apiError(404, "price_board_not_found", "Không tìm thấy bảng giá.");
  }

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
      type: rule.type,
      value: rule.value,
      timeslotIds: rule.slotIds,
      /** Bảng mang bộ giá riêng (tạo từ mẫu giá): số khung giờ có giá riêng; 0 = chỉ điều chỉnh % hoặc tiền */
      sheetSlots: row.court_price_board_prices.length,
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
    await this.assertVisible(BigInt(id));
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
    const ids = allowedCourtIds();
    if (ids) {
      where.AND = [
        {
          OR: [
            {
              scope: "courts",
              court_price_board_targets: { some: {}, every: { court_id: { in: ids } } },
            },
            {
              scope: "units",
              court_price_board_targets: {
                some: {},
                every: { court_units: { court_id: { in: ids } } },
              },
            },
            { scope: "partner", partner_id: { in: await this.partnersFullyIn(ids) } },
          ],
        },
      ];
    }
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
      adjustment_type: spec.type,
      adjustment_value: spec.value,
      // Bỏ trống khung giờ thì lưu NULL (điều chỉnh mọi khung, cũng xoá khung cũ khi sửa)
      timeslot_ids:
        spec.timeslotIds && spec.timeslotIds.length > 0 ? spec.timeslotIds : Prisma.DbNull,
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
    await this.assertSpecInScope(spec);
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
    await this.assertVisible(boardId);
    await this.assertSpecInScope(spec);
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
    await this.assertVisible(BigInt(id));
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
    await this.assertVisible(BigInt(id));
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
        adjustment_type: row.adjustment_type,
        adjustment_value: row.adjustment_value,
        timeslot_ids: parseSlotIds(row.timeslot_ids) ?? Prisma.DbNull,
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
  /**
   * Tạo bảng giá từ một mẫu giá (như `PriceTemplateService::createBoard` của 365sport): bảng có bộ giá riêng chép từ mẫu,
   * có hiệu lực theo khoảng ngày và thứ, thắng bảng khác theo độ ưu tiên. Giá sân chơi gốc không đổi; hết hạn hoặc tắt bảng
   * là giá trở về như cũ.
   */
  async createFromTemplate(user: AuthUser, templateId: number, body: BoardFromTemplate) {
    const template = await this.prisma.court_price_templates.findUnique({
      where: { id: BigInt(templateId) },
    });
    if (!template) throw apiError(404, "price_template_not_found", "Không tìm thấy mẫu giá.");
    if (!template.is_active) {
      throw apiError(409, "price_template_inactive", "Mẫu giá đang tắt, bật lên rồi dùng.");
    }
    const parsed = unitSlotsSchema.safeParse(template.slots);
    const slots = parsed.success ? parsed.data : [];
    if (slots.length === 0) {
      throw apiError(409, "price_template_empty", "Mẫu giá chưa có khung giờ nào.");
    }
    // Khung giờ của mẫu là khung dùng chung hoặc của đối tác: tìm (hoặc tạo) mã khung theo giờ
    const partnerId = template.partner_id;
    const now = new Date();
    const prices: { time_slot_id: bigint; price: number }[] = [];
    for (const slot of slots) {
      const id = await ensureTimeSlot(this.prisma, partnerId, slot, now);
      prices.push({ time_slot_id: id, price: slot.price });
    }
    const scope = body.unitIds.length > 0 ? ("units" as const) : ("courts" as const);
    const spec: BoardSpec = {
      name: body.name ?? `${template.name} (từ mẫu giá)`,
      note: body.note,
      scope,
      courtIds: scope === "courts" ? body.courtIds : [],
      unitIds: scope === "units" ? body.unitIds : [],
      startDate: body.startDate ?? null,
      endDate: body.endDate ?? null,
      weekdays: body.weekdays ?? null,
      priority: body.priority,
      isActive: body.isActive,
      // Bảng có bộ giá riêng không dùng điều chỉnh: để 0 như bảng ghi đè của 365sport
      type: "fixed",
      value: 0,
      timeslotIds: null,
    };
    await this.assertTargets(spec);
    await this.assertNoConflict(spec);
    const created = await this.prisma.court_price_boards.create({
      data: {
        ...this.data(spec),
        created_by: user.id,
        created_at: now,
        updated_at: now,
        court_price_board_targets: { create: this.targets(spec) },
        court_price_board_prices: { create: prices },
      },
      select: { id: true },
    });
    await this.logBoard(
      user.id,
      created.id,
      `Tạo bảng giá "${spec.name}" từ mẫu giá "${template.name}" (${prices.length} khung giờ có giá riêng).`,
    );
    return this.dtoById(created.id);
  }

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
      type: preset.type,
      value: preset.value,
      timeslotIds: await this.slotsInRanges(preset.ranges),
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

  /** Mã các khung giờ nằm trọn trong các khoảng giờ của mẫu (vd giờ thấp điểm 10:00 đến 15:00); không có khoảng thì null */
  private async slotsInRanges(
    ranges: { startMinute: number; endMinute: number }[] | null,
  ): Promise<number[] | null> {
    if (!ranges || ranges.length === 0) return null;
    const slots = await this.prisma.court_time_slots.findMany({
      where: {
        OR: ranges.map((r) => ({
          start_minute: { gte: r.startMinute },
          end_minute: { lte: r.endMinute },
        })),
      },
      select: { id: true },
    });
    return slots.length > 0 ? slots.map((slot) => Number(slot.id)) : null;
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
    await this.assertSpecInScope(spec);
    if (boardId) await this.assertVisible(BigInt(boardId));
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
      type: spec.type,
      value: spec.value,
      slotIds: spec.timeslotIds && spec.timeslotIds.length > 0 ? spec.timeslotIds : null,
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
      // Ngày mẫu: ngày đầu tiên từ hôm nay (hoặc từ ngày bắt đầu) mà bảng phủ và sân chơi có khung giờ được điều chỉnh
      const from = candidate.startDate && candidate.startDate > today ? candidate.startDate : today;
      let sample: { date: string; slot: ReturnType<typeof slotsOn>[number] } | null = null;
      for (let i = 0; i < 120 && !sample; i++) {
        const date = new Date(new Date(`${from}T00:00:00Z`).getTime() + i * 86_400_000)
          .toISOString()
          .slice(0, 10);
        if (candidate.endDate && date > candidate.endDate) break;
        if (!winningBoard([candidate], date)) continue;
        const slot = slotsOn(table, date).find((item) => boardCoversSlot(candidate, item.id));
        if (slot) sample = { date, slot };
      }
      if (!sample) return { ...base, state: "unmatched" as const };

      const raw = sample.slot.price;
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
        sampleMinute: sample.slot.startMinute,
        basePrice: raw,
        adjustedPrice: boardedPrice(raw, sample.slot.id, candidate),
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
