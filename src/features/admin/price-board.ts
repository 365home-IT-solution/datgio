import type { PriceBoard, PriceBoardScope, PriceBoardState } from "@/types/admin";
import { formatDay } from "./court-booking";
import { formatMoney } from "./format";
import { WEEKDAY_LABELS } from "./unit-slots";

export const SCOPE_LABEL: Record<PriceBoardScope, string> = {
  partner: "Đối tác",
  courts: "Chi nhánh",
  units: "Sân chơi",
};

export const STATE_LABEL: Record<
  PriceBoardState,
  { label: string; tone: "good" | "warn" | "neutral" | "bad" }
> = {
  running: { label: "Đang chạy", tone: "good" },
  waiting: { label: "Chờ đến ngày", tone: "warn" },
  expired: { label: "Đã hết hạn", tone: "neutral" },
  off: { label: "Đang tắt", tone: "neutral" },
};

/** "+15%", "-20%", "+10.000đ" */
export function formatAdjustment(
  board: Pick<PriceBoard, "type" | "value"> & { sheetSlots?: number },
): string {
  if (board.sheetSlots) return `Bộ giá riêng (${board.sheetSlots} khung)`;
  const sign = board.value > 0 ? "+" : "-";
  const amount = Math.abs(board.value);
  return board.type === "percentage" ? `${sign}${amount}%` : `${sign}${formatMoney(amount)}`;
}

/** Khoảng ngày: "Từ 01/01 đến 03/01", "Từ 01/01", "Đến 03/01" hoặc "Không giới hạn" */
export function formatBoardDates(board: Pick<PriceBoard, "startDate" | "endDate">): string {
  if (board.startDate && board.endDate) {
    return `${formatDay(board.startDate)} đến ${formatDay(board.endDate)}`;
  }
  if (board.startDate) return `Từ ${formatDay(board.startDate)}`;
  if (board.endDate) return `Đến ${formatDay(board.endDate)}`;
  return "Không giới hạn ngày";
}

/** "Thứ 7, CN" hoặc "Mọi ngày" */
export function formatBoardWeekdays(weekdays: number[] | null): string {
  if (!weekdays || weekdays.length === 0) return "Mọi ngày";
  return weekdays.map((day) => WEEKDAY_LABELS[day - 1]).join(", ");
}

/** "3 khung giờ" hoặc "Mọi khung giờ" */
export function formatBoardSlots(slotIds: PriceBoard["timeslotIds"]): string {
  if (!slotIds || slotIds.length === 0) return "Mọi khung giờ";
  return `${slotIds.length} khung giờ`;
}

/** Phạm vi áp dụng, ngắn gọn: tên đối tác, các chi nhánh hoặc các sân chơi */
export function formatBoardTargets(board: PriceBoard): string {
  if (board.scope === "partner") return board.partner?.name ?? "Đối tác";
  if (board.scope === "courts") {
    const names = board.courts.map((court) => court.name);
    return names.length > 2
      ? `${names.slice(0, 2).join(", ")} và ${names.length - 2} nơi khác`
      : names.join(", ");
  }
  const names = board.units.map((unit) => `${unit.name} (${unit.courtName})`);
  return names.length > 2
    ? `${names.slice(0, 2).join(", ")} và ${names.length - 2} sân khác`
    : names.join(", ");
}
