/**
 * Ảnh / file upload của WordPress được phục vụ qua domain chính của website:
 *   https://365home.vn/wp-content/uploads/...  →(proxy)→  https://cms.365home.vn/wp-content/uploads/...
 * để Google Hình ảnh và liên kết tới file tính cho domain chính, không phải domain CMS.
 *
 * - Proxy: Route Handler src/app/wp-content/uploads/[...path] (và /app/uploads của Bedrock),
 *   tự đặt Cache-Control (rewrite ra ngoài của next.config không áp được header).
 * - Đổi URL: rewriteWpUrls() đổi URL uploads trong nội dung, og:image, schema, sitemap, RSS.
 *
 * Tắt bằng WORDPRESS_PROXY_UPLOADS=false. Ảnh đã offload sang CDN có domain riêng thì URL
 * không thuộc host WordPress nên vốn không bị đổi.
 */
import { env } from "@/config/env";

/** Thư mục uploads chuẩn và của Bedrock (roots.io). */
export const UPLOAD_PREFIXES = ["/wp-content/uploads/", "/app/uploads/"] as const;

export function proxyUploadsEnabled(): boolean {
  return Boolean(env.wordpressUrl) && env.proxyUploads;
}

/** Đường dẫn (sau gốc WordPress) có thuộc thư mục uploads không. */
export function isUploadPath(path: string): boolean {
  return UPLOAD_PREFIXES.some((prefix) => path.startsWith(prefix));
}
