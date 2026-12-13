import { type NextRequest, NextResponse } from "next/server";
import { listWards, LocationsError } from "@/services/locations/vietnam";

/** Danh sách Phường/Xã của một Tỉnh/Thành phố (`?province=<mã>`) cho form đăng ký công khai (cache 24 giờ). */
export async function GET(request: NextRequest) {
  const province = Number(request.nextUrl.searchParams.get("province"));
  if (!Number.isInteger(province) || province <= 0) {
    return NextResponse.json(
      { message: "Mã Tỉnh/Thành phố không hợp lệ." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    return NextResponse.json(await listWards(province), {
      headers: { "Cache-Control": "public, max-age=3600" },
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
