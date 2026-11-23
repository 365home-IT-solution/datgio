/**
 * Chuẩn hoá số di động Việt Nam về dạng `0xxxxxxxxx` (cho phép khoảng trắng, dấu chấm, gạch,
 * tiền tố +84 / 84 khi nhập). Sai định dạng thì trả `null`.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s.-]/g, "");
  const match = /^(?:\+?84|0)([35789]\d{8})$/.exec(digits);
  return match ? `0${match[1]}` : null;
}

/** "0912345678" → "0912 345 678" để dễ đọc */
export function formatPhone(phone: string): string {
  return phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
}
