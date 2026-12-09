import type { NextRequest } from "next/server";
import { env } from "@/config/env";

/**
 * Chuyển tiếp luồng thời gian thực (Server-Sent Events) của lưới giờ đặt sân từ backend tới trình duyệt. Trình duyệt không
 * gọi thẳng backend nên đi qua route này; luồng chỉ báo "có thay đổi" (không mang dữ liệu đơn) nên công khai được. Đóng kết
 * nối phía trình duyệt thì đóng luôn kết nối tới backend.
 */
export async function GET(request: NextRequest) {
  const court = request.nextUrl.searchParams.get("court");
  if (court !== null && !/^\d{1,10}$/.test(court)) {
    return new Response("Mã sân không hợp lệ.", { status: 400 });
  }
  const forwarded = request.headers.get("x-forwarded-for");
  let upstream: Response;
  try {
    upstream = await fetch(`${env.backendUrl}/court-events${court ? `?court=${court}` : ""}`, {
      headers: {
        Accept: "text/event-stream",
        ...(forwarded ? { "X-Forwarded-For": forwarded } : {}),
      },
      cache: "no-store",
      signal: request.signal,
    });
  } catch {
    return new Response("Không kết nối được máy chủ.", { status: 503 });
  }
  if (!upstream.ok || !upstream.body) {
    return new Response("Không mở được luồng thời gian thực.", {
      status: upstream.status === 429 ? 429 : 502,
    });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      // Báo nginx không đệm luồng, nếu không tin tới chậm hoặc dồn lại
      "X-Accel-Buffering": "no",
    },
  });
}
