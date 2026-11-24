import { NextResponse, type NextRequest } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import { adminApi } from "@/services/backend/admin";
import { FOLDER_PATH, MAX_IMAGE_BYTES, mediaApi } from "@/services/backend/media";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

const PICKER_PAGE_MAX = 48;

/**
 * Danh sách ảnh trong thư viện cho hộp "Chọn từ thư viện" ở form phòng (trình duyệt không cầm token backend).
 * Chỉ đọc: tìm theo `q`, lọc theo thư mục `folder`, phân trang `page` / `limit`.
 */
export async function GET(request: NextRequest) {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const params = request.nextUrl.searchParams;
  const folder = params.get("folder") ?? undefined;
  if (folder && !FOLDER_PATH.test(folder)) return error(400, "Thư mục ảnh không hợp lệ.");
  const page = Math.max(1, Number(params.get("page")) || 1);
  const limit = Math.min(PICKER_PAGE_MAX, Math.max(1, Number(params.get("limit")) || 24));
  try {
    const list = await adminApi.mediaList(token, {
      q: params.get("q")?.trim().slice(0, 100) || undefined,
      folder,
      status: "all",
      page,
      limit,
    });
    return NextResponse.json(list, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}

/**
 * Tải một ảnh công khai lên backend (API 1, bất đồng bộ). Trình duyệt không cầm token backend nên đi qua
 * route này: kiểm tra quyền admin và kích thước, chuyển file kèm token. Tải nhiều ảnh: gọi mỗi ảnh một lần.
 */
export async function POST(request: NextRequest) {
  const token = await adminTokenOrNull();
  if (!token) return error(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const folder = form?.get("folder");
  if (!(file instanceof File) || file.size === 0) return error(400, "Vui lòng chọn ảnh.");
  if (file.size > MAX_IMAGE_BYTES) return error(413, "Ảnh quá lớn, tối đa 15 MB.");
  if (typeof folder !== "string" || !FOLDER_PATH.test(folder)) {
    return error(400, "Thư mục ảnh không hợp lệ.");
  }

  try {
    const image = await mediaApi.uploadImage(
      token,
      file,
      folder,
      request.headers.get("x-forwarded-for"),
    );
    return NextResponse.json(image, { status: 201 });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}
