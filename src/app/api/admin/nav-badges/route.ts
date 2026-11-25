import { NextResponse } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { adminApi } from "@/services/backend/admin";

/** Số việc cần xử lý cho huy hiệu ở menu admin; menu hỏi lại định kỳ nên luôn `no-store`. */
export async function GET() {
  const token = await adminTokenOrNull();
  if (!token) {
    return NextResponse.json(
      { message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    return NextResponse.json(await adminApi.navBadges(token), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "Không tải được số liệu." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
