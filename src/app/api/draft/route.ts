import { draftMode } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { env } from "@/config/env";
import { routes } from "@/constants/routes";
import { safeEqual } from "@/lib/security";
import { getPreviewPost } from "@/services/wordpress/api";

/**
 * Bật Draft Mode để xem trước bài nháp WordPress.
 * WordPress đổi nút "Xem trước" thành:
 *   /api/draft?secret=<WORDPRESS_PREVIEW_SECRET>&type=post&id=<ID>
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  if (!safeEqual(searchParams.get("secret"), env.previewSecret)) {
    return new Response("Invalid secret", { status: 401 });
  }

  const id = Number(searchParams.get("id"));
  // WordPress chỉ quản lý bài viết → chỉ xem trước post
  if (!Number.isInteger(id) || id <= 0) {
    return new Response("Invalid id", { status: 400 });
  }

  // Xác nhận nội dung tồn tại trước khi bật Draft Mode (và tránh open redirect)
  const content = await getPreviewPost(id);
  if (!content) {
    return new Response("Content not found (kiểm tra WORDPRESS_APP_USER/PASSWORD)", {
      status: 404,
    });
  }

  (await draftMode()).enable();
  redirect(routes.preview(content.id));
}
