import { connection } from "next/server";

/** Mã giữ chỗ mà `generateStaticParams` trả về khi lúc build không đọc được danh sách từ backend */
const BUILD_PLACEHOLDER = "__placeholder__";

/**
 * Đọc dữ liệu của trang chi tiết mà vẫn trả đúng HTTP 404 cho mã không tồn tại.
 *
 * `await connection()` đặt vô điều kiện làm phản hồi bắt đầu stream trước khi `notFound()` chạy nên mã sai vẫn
 * trả 200. Ở đây mã thật đọc backend ngay (không có bản ghi thì `notFound()` chạy trước khi stream, ra 404);
 * chỉ mã giữ chỗ của lượt build (CI không có backend) mới dời sang lúc có request.
 */
export async function readOrDefer<T>(slug: string, read: () => Promise<T>): Promise<T> {
  if (slug === BUILD_PLACEHOLDER) await connection();
  return read();
}
