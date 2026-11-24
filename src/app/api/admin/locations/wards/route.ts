import { type NextRequest, NextResponse } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { listWards, LocationsError } from "@/services/locations/vietnam";

/** Danh sách Phường/Xã của một Tỉnh/Thành phố (`?province=<mã>`) cho ô chọn địa chỉ (chỉ admin; cache 24 giờ). */
export async function GET(request: NextRequest) {
  if (!(await adminTokenOrNull())) {
    return NextResponse.json(
      { message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const province = Number(request.nextUrl.searchParams.get("province"));
  if (!Number.isInteger(province) || province <= 0) {
    return NextResponse.json(
      { message: "Mã Tỉnh/Thành phố không hợp lệ." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    return NextResponse.json(await listWards(province), {
      headers: { "Cache-Control": "private, max-age=3600" },
    });
  } catch (error) {
    if (error instanceof LocationsError) {
      return NextResponse.json(
        { message: error.message },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
