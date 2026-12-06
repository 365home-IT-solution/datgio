import type { NextRequest } from "next/server";
import { env } from "@/config/env";

const KINDS = { live: "camera-live", media: "camera-media" } as const;
const FORWARDED = ["content-type", "content-length", "content-range", "accept-ranges"] as const;

/**
 * Chuyển tiếp luồng trực tiếp và video phát lại của camera từ backend tới trình duyệt. Trình duyệt không gọi thẳng backend
 * nên đi qua route này; quyền nằm ở link ký sẵn ngắn hạn do backend cấp cho admin (không có cookie hay khoá nào đi kèm).
 * Hỗ trợ `Range` để tua video; đóng kết nối phía trình duyệt thì đóng luôn kết nối tới backend.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/camera/[kind]/[token]/[file]">,
) {
  const { kind, token, file } = await context.params;
  if (!(kind in KINDS) || !/^[\w.-]{20,2000}$/.test(token) || !/^[\w.-]{1,40}$/.test(file)) {
    return new Response("Link không hợp lệ.", { status: 400 });
  }
  const range = request.headers.get("range");
  let upstream: Response;
  try {
    upstream = await fetch(
      `${env.backendUrl}/public/${KINDS[kind as keyof typeof KINDS]}/${token}/${file}`,
      {
        headers: range ? { Range: range } : {},
        cache: "no-store",
        signal: request.signal,
      },
    );
  } catch {
    return new Response("Không kết nối được máy chủ.", { status: 503 });
  }
  if (!upstream.body || upstream.status >= 400) {
    return new Response("Không mở được camera.", {
      status: upstream.status === 403 ? 403 : 502,
    });
  }
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Accel-Buffering": "no" });
  for (const name of FORWARDED) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}
