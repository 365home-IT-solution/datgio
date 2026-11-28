/**
 * Bảng giá nâng cao (Price Board của 365sport, giai đoạn 2). Thuần tính toán, không đụng database.
 *
 * Chọn bảng thắng của (sân chơi, ngày): chỉ các bảng đang bật, phủ ngày đó (khoảng ngày và thứ), xếp theo độ ưu tiên cao
 * hơn, rồi phạm vi hẹp hơn (sân chơi > chi nhánh > đối tác), rồi ngày bắt đầu mới hơn, rồi mã lớn hơn (như `winningItem`
 * của `PriceBoardSyncService`). Chỉ MỘT bảng thắng được áp dụng, không cộng dồn.
 */

export type BoardScope = "units" | "courts" | "partner";
export type AdjustmentType = "percentage" | "fixed";

/** Phạm vi càng hẹp thì hạng càng cao */
export const SCOPE_RANK: Record<BoardScope, number> = { partner: 1, courts: 2, units: 3 };

export type BoardRange = { startMinute: number; endMinute: number };

export type BoardRule = {
  id: number;
  name: string;
  scope: BoardScope;
  priority: number;
  /** YYYY-MM-DD; null = không giới hạn */
  startDate: string | null;
  endDate: string | null;
  /** Thứ áp dụng (1 = Thứ 2 … 7 = Chủ nhật); null = mọi ngày */
  weekdays: number[] | null;
  type: AdjustmentType;
  value: number;
  /** Chỉ điều chỉnh các khung giờ này (mã khung giờ, như `adjustment_timeslot_ids` của 365sport); null = mọi khung giờ */
  slotIds: number[] | null;
  /** Bộ giá riêng (mã khung giờ → giá): có thì thay giá của khung trong ngày bảng thắng; null = chỉ điều chỉnh % hoặc tiền */
  sheet?: Record<number, number> | null;
};

/** "2026-11-29" → thứ 1..7 (Thứ 2 … Chủ nhật), tính theo lịch, không phụ thuộc múi giờ máy chủ */
const weekdayOf = (date: string): number => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
};

/** Bảng có phủ ngày `date` không (khoảng ngày và thứ) */
export function boardCovers(rule: BoardRule, date: string): boolean {
  if (rule.startDate && date < rule.startDate) return false;
  if (rule.endDate && date > rule.endDate) return false;
  if (rule.weekdays && rule.weekdays.length > 0 && !rule.weekdays.includes(weekdayOf(date))) {
    return false;
  }
  return true;
}

/** Thứ tự thắng: độ ưu tiên, rồi hạng phạm vi, rồi ngày bắt đầu mới hơn (không có ngày thì thấp nhất), rồi mã lớn hơn */
export function compareBoards(a: BoardRule, b: BoardRule): number {
  return (
    b.priority - a.priority ||
    SCOPE_RANK[b.scope] - SCOPE_RANK[a.scope] ||
    (b.startDate ?? "").localeCompare(a.startDate ?? "") ||
    b.id - a.id
  );
}

/** Bảng thắng của ngày `date` trong số `rules` (đã là các bảng đang bật của sân chơi); null nếu không bảng nào phủ ngày đó */
export function winningBoard(rules: BoardRule[], date: string): BoardRule | null {
  const covering = rules.filter((rule) => boardCovers(rule, date));
  if (covering.length === 0) return null;
  return covering.sort(compareBoards)[0];
}

/** Điều chỉnh giá một khung giờ: % hoặc cộng thêm số tiền, làm tròn 1.000đ sau khi tính và không bao giờ âm */
export function adjustPrice(price: number, rule: Pick<BoardRule, "type" | "value">): number {
  const raw = rule.type === "fixed" ? price + rule.value : price * (1 + rule.value / 100);
  return Math.max(0, Math.round(raw / 1000) * 1000);
}

/** Bảng có điều chỉnh khung giờ `slotId` không (không giới hạn khung thì điều chỉnh mọi khung) */
export function boardCoversSlot(rule: BoardRule, slotId: number): boolean {
  return !rule.slotIds || rule.slotIds.length === 0 || rule.slotIds.includes(slotId);
}

/** Giá của khung giờ sau khi áp bảng thắng (nếu bảng điều chỉnh khung đó); không có bảng thì giữ giá gốc */
export function boardedPrice(price: number, slotId: number, rule: BoardRule | null): number {
  if (!rule) return price;
  // Bảng có bộ giá riêng: giá của khung nằm trong bộ giá thay giá sân; khung không có trong bộ giá giữ giá sân
  if (rule.sheet) return rule.sheet[slotId] ?? price;
  if (!boardCoversSlot(rule, slotId)) return price;
  return adjustPrice(price, rule);
}

/** Hai khoảng ngày (null = không giới hạn) có giao nhau không */
export function datesOverlap(
  a: { startDate: string | null; endDate: string | null },
  b: { startDate: string | null; endDate: string | null },
): boolean {
  const aStart = a.startDate ?? "0000-00-00";
  const aEnd = a.endDate ?? "9999-99-99";
  const bStart = b.startDate ?? "0000-00-00";
  const bEnd = b.endDate ?? "9999-99-99";
  return aStart <= bEnd && bStart <= aEnd;
}

/** Hai tập thứ (null hoặc rỗng = mọi ngày) có chung ngày nào không */
export function weekdaysOverlap(a: number[] | null, b: number[] | null): boolean {
  if (!a || a.length === 0 || !b || b.length === 0) return true;
  return a.some((day) => b.includes(day));
}

/** Thứ (1..7) ↔ mặt nạ bit lưu ở DB; mặt nạ rỗng hoặc đủ 7 ngày nghĩa là mọi ngày (null) */
export function maskToBoardWeekdays(mask: number | null): number[] | null {
  if (mask === null || mask === 0) return null;
  const days = [1, 2, 3, 4, 5, 6, 7].filter((day) => mask & (1 << (day - 1)));
  return days.length === 7 ? null : days;
}

export function boardWeekdaysToMask(days: number[] | null | undefined): number | null {
  if (!days || days.length === 0) return null;
  const mask = [...new Set(days)].reduce((sum, day) => sum | (1 << (day - 1)), 0);
  return mask === 127 ? null : mask;
}

/** Mẫu có sẵn (như `price_boards.is_template` của 365sport): sao chép một lần, mặc định tắt */
export type BoardPreset = {
  code: "weekend" | "holiday" | "low_hours" | "opening";
  name: string;
  description: string;
  tags: string[];
  scope: BoardScope;
  priority: number;
  weekdays: number[] | null;
  type: AdjustmentType;
  value: number;
  /** Khoảng giờ của mẫu: khi dùng mẫu, các khung giờ nằm trọn trong khoảng này thành khung được điều chỉnh */
  ranges: BoardRange[] | null;
  /** Bắt buộc chọn ngày bắt đầu và kết thúc */
  requiresDates: boolean;
};

export const BOARD_PRESETS: BoardPreset[] = [
  {
    code: "weekend",
    name: "Cuối tuần",
    description: "Tăng 15% cho mọi sân vào thứ 7 và chủ nhật.",
    tags: ["theo thứ"],
    scope: "partner",
    priority: 10,
    weekdays: [6, 7],
    type: "percentage",
    value: 15,
    ranges: null,
    requiresDates: false,
  },
  {
    code: "holiday",
    name: "Lễ Tết",
    description: "Tăng giá dịp lễ Tết: +30% theo giờ. Bắt buộc chọn ngày.",
    tags: ["lễ"],
    scope: "partner",
    priority: 30,
    weekdays: null,
    type: "percentage",
    value: 30,
    ranges: null,
    requiresDates: true,
  },
  {
    code: "low_hours",
    name: "Giờ thấp điểm",
    description: "Giảm 20% chỉ các khung giờ vắng 10:00 đến 15:00 để kéo khách.",
    tags: ["giờ vắng"],
    scope: "partner",
    priority: 5,
    weekdays: null,
    type: "percentage",
    value: -20,
    ranges: [{ startMinute: 600, endMinute: 900 }],
    requiresDates: false,
  },
  {
    code: "opening",
    name: "Khai trương",
    description: "Giảm 15% mọi sân của chi nhánh mới trong vài tuần đầu. Bắt buộc chọn ngày.",
    tags: ["khuyến mãi"],
    scope: "courts",
    priority: 20,
    weekdays: null,
    type: "percentage",
    value: -15,
    ranges: null,
    requiresDates: true,
  },
];
