import { NextResponse, type NextRequest } from "next/server";
import { searchCourts } from "@/features/court/search-courts";

/**
 * Gợi ý sân khi gõ ô tìm kiếm: `GET /api/courts/search?q=<từ khoá>&limit=<1..10>`. Dữ liệu sân công khai (đã cache phía
 * server) nên không cần đăng nhập; trình duyệt không gọi thẳng backend nên đi qua route này.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 60);
  const limit = Math.min(10, Math.max(1, Number(params.get("limit")) || 6));
  if (q.length === 0) return NextResponse.json({ items: [] });
  const items = await searchCourts(q, limit);
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
