import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const json = (status: number, body: unknown) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Gửi biểu mẫu có tệp đính kèm (PDF, ảnh, Excel, Word, tối đa 10 MB mỗi tệp): trình duyệt không gọi thẳng backend nên đi
 * qua route này, chỉ chuyển tiếp nội dung form kèm IP khách để backend giới hạn 10 lần mỗi phút.
 */
export async function POST(
  request: NextRequest,
  { params }: RouteContext<"/api/forms/[id]/submit">,
) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) return json(400, { message: "Mã biểu mẫu không hợp lệ." });
  const form = await request.formData().catch(() => null);
  if (!form) return json(400, { message: "Thông tin gửi lên không hợp lệ." });
  for (const value of form.values()) {
    if (value instanceof File && value.size > MAX_FILE_BYTES) {
      return json(413, { message: "Tệp quá lớn, tối đa 10 MB." });
    }
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  const upstream = await fetch(`${env.backendUrl}/public/forms/${id}/submit`, {
    method: "POST",
    headers: forwardedFor ? { "X-Forwarded-For": forwardedFor } : {},
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  }).catch(() => null);
  if (!upstream) return json(503, { message: "Không kết nối được máy chủ datgio.vn." });
  const data = (await upstream.json().catch(() => null)) as { message?: string } | null;
  if (!upstream.ok) {
    return json(upstream.status, { message: data?.message ?? "Không gửi được biểu mẫu." });
  }
  return json(200, { message: data?.message ?? "Cảm ơn bạn, chúng tôi đã nhận được thông tin." });
}
