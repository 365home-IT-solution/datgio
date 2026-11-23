import type { PillTone } from "@/features/admin/components/list-ui";

/**
 * Nhãn trạng thái của một lượt đặt phòng, dùng ở trang tổng quan (`className`) và danh sách đặt phòng
 * (`tone` cho `StatusPill`).
 */
export function bookingStage(booking: {
  cancelled: boolean;
  stage: string;
  payment: string | null;
}): { label: string; tone: PillTone; className?: string } {
  if (booking.cancelled) {
    return { label: "Đã huỷ", tone: "bad", className: "text-destructive" };
  }
  switch (booking.stage) {
    case "checked_in":
      return {
        label: "Đã nhận phòng",
        tone: "dark",
        className: "bg-primary text-primary-foreground",
      };
    case "staying":
      return { label: "Đang ở", tone: "good" };
    case "checked_out":
      return { label: "Đã trả phòng", tone: "neutral", className: "text-muted-foreground" };
    default:
      return booking.payment === "paid"
        ? { label: "Đã thanh toán", tone: "good" }
        : { label: "Chờ nhận phòng", tone: "warn" };
  }
}
