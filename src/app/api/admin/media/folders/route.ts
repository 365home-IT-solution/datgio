import { NextResponse } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { adminApi } from "@/services/backend/admin";
import { BackendError } from "@/services/backend/client";

const NO_STORE = { "Cache-Control": "no-store" };

/** Cây thư mục ảnh, cho bộ lọc thư mục trong hộp "Chọn từ thư viện" (chỉ đọc). */
export async function GET() {
  const token = await adminTokenOrNull();
  if (!token) {
    return NextResponse.json(
      { message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: NO_STORE },
    );
  }
  try {
    return NextResponse.json(await adminApi.mediaFolders(token), { headers: NO_STORE });
  } catch (cause) {
    if (cause instanceof BackendError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status, headers: NO_STORE },
      );
    }
    throw cause;
  }
}
