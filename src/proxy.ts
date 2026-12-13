import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Chặn sớm khu vực /admin khi chưa đăng nhập tài khoản admin (kiểm tra lạc quan: chỉ giải mã cookie
 * phiên NextAuth, không gọi backend). Kiểm tra chính thức vẫn nằm ở `requireAdmin()` trong từng trang / action.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname.startsWith("/admin/login");
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET }).catch(
    () => null,
  );
  const isAdmin = token?.account?.kind === "admin" || token?.account?.kind === "partner";

  if (!isAdmin && !isLogin) {
    const url = new URL("/admin/login/", request.url);
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }
  if (isAdmin && isLogin) {
    return NextResponse.redirect(new URL("/admin/", request.url));
  }

  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
