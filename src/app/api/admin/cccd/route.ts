import { NextResponse, type NextRequest } from "next/server";
import { adminTokenOrNull, staffTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { CCCD_PATH, MAX_DOCUMENT_BYTES, privateFilesApi } from "@/services/backend/media";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Tải ảnh CCCD lên backend (lưu riêng tư, không có URL công khai). Trình duyệt không cầm token backend
 * nên đi qua route này: kiểm tra quyền admin và kích thước rồi chuyển file kèm token.
 */
export async function POST(request: NextRequest) {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return error(400, "Vui lòng chọn ảnh CCCD.");
  if (file.size > MAX_DOCUMENT_BYTES) return error(413, "Ảnh quá lớn, tối đa 8 MB.");

  try {
    const saved = await privateFilesApi.uploadCccd(
      token,
      file,
      request.headers.get("x-forwarded-for"),
    );
    return NextResponse.json(saved, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}

/** Xem ảnh riêng tư (`?path=`): admin, hoặc chủ sân với biên lai của đơn thuộc sân mình (backend kiểm tra), không cho trình duyệt hay proxy lưu lại. */
export async function GET(request: NextRequest) {
  const token = await staffTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const path = request.nextUrl.searchParams.get("path") ?? "";
  if (!CCCD_PATH.test(path)) return error(400, "Đường dẫn ảnh không hợp lệ.");

  try {
    const upstream = await privateFilesApi.read(token, path);
    if (!upstream.ok || !upstream.body)
      return error(upstream.status === 404 ? 404 : 502, "Không xem được ảnh.");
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
