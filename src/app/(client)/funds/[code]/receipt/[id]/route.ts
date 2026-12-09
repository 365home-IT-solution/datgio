import { NextResponse, type NextRequest } from "next/server";
import { customerTokenOrNull } from "@/features/tournament/load";
import { BackendError } from "@/services/backend/client";
import { fundApi } from "@/services/backend/fund";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/** Xem ảnh biên lai (tệp riêng tư): chỉ trưởng nhóm và người góp, backend kiểm tra quyền */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string; id: string }> },
) {
  const { code, id } = await params;
  const receiptId = Number(id);
  if (!/^[A-Za-z0-9]{8}$/.test(code) || !Number.isInteger(receiptId) || receiptId <= 0) {
    return error(400, "Đường dẫn không hợp lệ.");
  }
  const token = await customerTokenOrNull();
  if (!token) return error(401, "Vui lòng đăng nhập.");
  try {
    const upstream = await fundApi.receipt(token, code.toUpperCase(), receiptId);
    if (!upstream.ok || !upstream.body) {
      return error(upstream.status === 404 ? 404 : 502, "Không xem được biên lai.");
    }
    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}
