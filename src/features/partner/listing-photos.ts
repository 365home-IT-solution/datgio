import { imageToDataUrl } from "@/lib/image";
import type { ListingPhoto } from "./partner-data";

/** Ảnh tải lên → ảnh đã thu nhỏ (bỏ qua ảnh trình duyệt không đọc được). */
export async function filesToPhotos(files: File[]): Promise<ListingPhoto[]> {
  const results = await Promise.allSettled(files.map((file) => imageToDataUrl(file)));
  return results.flatMap((result, index) =>
    result.status === "fulfilled"
      ? [{ id: crypto.randomUUID(), url: result.value, name: files[index].name }]
      : [],
  );
}
