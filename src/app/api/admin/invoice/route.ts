import { NextResponse, type NextRequest } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { MAX_INVOICE_BYTES, privateFilesApi } from "@/services/backend/media";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Tải tệp hoá đơn VAT (PDF, XML, ảnh, tối đa 10 MB) lên backend (lưu riêng tư). Trình duyệt không cầm token backend nên
 * đi qua route này: kiểm tra quyền admin và kích thước rồi chuyển tệp kèm token.
 */
export async function POST(request: NextRequest) {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return error(400, "Vui lòng chọn tệp hoá đơn.");
  if (file.size > MAX_INVOICE_BYTES) return error(413, "Tệp quá lớn, tối đa 10 MB.");

  try {
    const saved = await privateFilesApi.uploadInvoice(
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
