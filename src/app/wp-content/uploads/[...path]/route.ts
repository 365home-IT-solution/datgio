import { proxyUpload } from "@/services/wordpress/uploads-proxy";

/** Ảnh / file upload của WordPress phục vụ qua domain chính (xem src/services/wordpress/uploads.ts). */
type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, { params }: Context) {
  return proxyUpload(request, "/wp-content/uploads/", (await params).path);
}

export async function HEAD(request: Request, { params }: Context) {
  return proxyUpload(request, "/wp-content/uploads/", (await params).path);
}
