/**
 * Request `/wp-json/...` chỉ tới được Next.js khi máy chủ web không chuyển nó cho WordPress (chưa cài, hoặc
 * `WORDPRESS_URL` trỏ nhầm về chính website). Trả 404 ngay: `wpFetch` coi như không có dữ liệu. Không có route này
 * thì trang bắt URL lạ lại hỏi WordPress, tức là website tự gọi lại mình cho tới khi hết giờ.
 */
function notInstalled() {
  return Response.json(
    { code: "wordpress_unavailable", message: "WordPress chưa được cài ở địa chỉ này." },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export const GET = notInstalled;
export const HEAD = notInstalled;
export const POST = notInstalled;
