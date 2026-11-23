/**
 * Thu nhỏ ảnh (cạnh dài tối đa `maxSize`) và trả về data URL JPEG, để lưu được trong trình duyệt
 * mà không chiếm quá nhiều dung lượng. Chỉ chạy trên trình duyệt.
 */
export async function imageToDataUrl(file: File, maxSize = 1600, quality = 0.82): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
