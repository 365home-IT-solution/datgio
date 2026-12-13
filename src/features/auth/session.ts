import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { routes } from "@/constants/routes";
import type { StaffUser } from "@/types/auth";
import { authOptions } from "./auth-options";

/** Tài khoản đang đăng nhập (đọc cookie phiên NextAuth), `null` nếu chưa đăng nhập */
export async function getAccount() {
  // getServerSession gọi `new Date()` trước khi đọc cookie: Cache Components chặn giá trị đó lúc
  // prerender, nên báo rõ là phần này chỉ chạy lúc có request
  await connection();
  const session = await getServerSession(authOptions);
  return session?.account ?? null;
}

/**
 * Data Access Layer: gọi ở MỌI Server Component / Server Action của admin.
 * proxy.ts chỉ là lớp chặn sớm, không thay thế bước kiểm tra này.
 */
export async function requireAdmin(): Promise<StaffUser> {
  const account = await getAccount();
  // Đối tác chỉ vào được các màn hình backend cho phép (mã giảm giá, khuyến mãi...); backend mới là nơi chặn thật
  if (account?.kind !== "admin" && account?.kind !== "partner") redirect(routes.adminLogin);
  return account;
}
