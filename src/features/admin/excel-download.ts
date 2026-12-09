import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { adminApi } from "@/services/backend/admin";
import { BackendError } from "@/services/backend/client";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Tải tệp Excel do backend dựng. Trình duyệt không cầm token backend nên đi qua route Next.js: kiểm tra quyền admin, chỉ
 * chuyển các tham số lọc được phép, rồi trả tệp .xlsx.
 */
export async function excelDownload(
  request: NextRequest,
  path: string,
  allowed: readonly string[],
): Promise<NextResponse> {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  const params: Record<string, string | undefined> = {};
  for (const key of allowed) {
    const value = request.nextUrl.searchParams.get(key);
    if (value && value.length <= 100) params[key] = value;
  }
  try {
    const file = await adminApi.excelExport(token, path, params);
    return new NextResponse(Buffer.from(file.xlsx, "base64"), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Export-Truncated": file.truncated ? "1" : "0",
      },
    });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}
