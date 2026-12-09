import { NextResponse } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { listProvinces, LocationsError } from "@/services/locations/vietnam";

/** Danh sách Tỉnh/Thành phố hiện hành cho ô chọn địa chỉ (chỉ admin; dữ liệu cache 24 giờ ở server). */
export async function GET() {
  if (!(await adminTokenOrNull())) {
    return NextResponse.json(
      { message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    return NextResponse.json(await listProvinces(), {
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
