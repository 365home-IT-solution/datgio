import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/config/env";
import { getBackendAccessToken } from "@/features/auth/backend-token";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/** Khách tải tệp hoá đơn VAT đã xuất của mình: chuyển tiếp từ backend kèm token của khách đang đăng nhập */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/api/account/court-invoices/[id]/file">,
) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) return error(400, "Mã hoá đơn không hợp lệ.");
  const token = await getBackendAccessToken();
  if (!token) return error(401, "Vui lòng đăng nhập để tải hoá đơn.");
  const upstream = await fetch(`${env.backendUrl}/court-invoices/${id}/file`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  if (!upstream) return error(503, "Không kết nối được máy chủ datgio.vn.");
  if (!upstream.ok || !upstream.body) {
    return error(upstream.status === 404 ? 404 : 502, "Không tải được hoá đơn.");
  }
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": upstream.headers.get("content-disposition") ?? "attachment",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
