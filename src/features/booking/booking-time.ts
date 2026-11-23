/**
 * Định dạng thời điểm (ms) của đơn theo giờ máy người xem. Chỉ gọi ở component client đã nạp xong
 * (giờ máy khác giờ server nên không render ở server).
 */

/** "Thứ Ba, 17/11" */
export function formatDay(at: number): string {
  const text = new Date(at).toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "20:30" */
export function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}
