import { NextResponse } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { mediaApi } from "@/services/backend/media";

const NO_STORE = { "Cache-Control": "no-store" };

/** API 2: trạng thái xử lý ảnh (giao diện hỏi lặp tới khi `completed` / `failed`) */
export async function GET(_request: Request, { params }: RouteContext<"/api/admin/media/[id]">) {
  const token = await adminTokenOrNull();
  if (!token) {
    return NextResponse.json(
      { message: "Phiên đăng nhập đã hết hạn." },
      { status: 401, headers: NO_STORE },
    );
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json(
      { message: "Mã ảnh không hợp lệ." },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    return NextResponse.json(await mediaApi.get(token, id), { headers: NO_STORE });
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
