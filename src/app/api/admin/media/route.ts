import { NextResponse, type NextRequest } from "next/server";
import { adminTokenOrNull } from "@/features/admin/admin-api";
import { BackendError } from "@/services/backend/client";
import {
  MAX_IMAGE_BYTES,
  mediaApi,
  PUBLIC_IMAGE_FOLDERS,
  type PublicImageFolder,
} from "@/services/backend/media";

const error = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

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
  if (typeof folder !== "string" || !PUBLIC_IMAGE_FOLDERS.includes(folder as PublicImageFolder)) {
    return error(400, "Thư mục ảnh không hợp lệ.");
  }

  try {
    const image = await mediaApi.uploadImage(
      token,
      file,
      folder as PublicImageFolder,
      request.headers.get("x-forwarded-for"),
    );
    return NextResponse.json(image, { status: 201 });
  } catch (cause) {
    if (cause instanceof BackendError) return error(cause.status, cause.message);
    throw cause;
  }
}
