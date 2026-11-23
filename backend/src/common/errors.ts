import { HttpException } from "@nestjs/common";

/**
 * Lỗi API có mã ổn định để Next.js nhận biết (`code`) và thông báo tiếng Việt cho người dùng
 * (`message`). Body trả về: `{ statusCode, code, message, ...extra }`.
 */
export function apiError(
  statusCode: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
) {
  return new HttpException({ statusCode, code, message, ...extra }, statusCode);
}
