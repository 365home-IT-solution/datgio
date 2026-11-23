/**
 * Hiệu ứng "xuất hiện" dùng chung cho khu đối tác: mờ dần và trượt nhẹ lên trong 300 ms. Gắn vào phần
 * tử có `key` thay đổi (bước, mục, tháng...) để chạy lại mỗi lần chuyển. Tắt khi hệ điều hành bật giảm
 * chuyển động.
 */
export const APPEAR =
  "animate-in duration-300 ease-out fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none";

/** Như `APPEAR` nhưng chỉ mờ dần (cho vùng lớn như cả lịch, không cần trượt). */
export const FADE = "animate-in duration-300 ease-out fade-in-0 motion-reduce:animate-none";
