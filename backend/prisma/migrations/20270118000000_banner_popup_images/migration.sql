-- Banner và popup chọn ảnh từ thư viện media: thêm `image_id` để theo dõi ảnh đang được dùng (không bị dọn nhầm).
-- Cột `image` cũ giữ nguyên và lưu địa chỉ ảnh bản lớn để tương thích với dữ liệu cũ.
ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "image_id" bigint;
ALTER TABLE "popup_images" ADD COLUMN IF NOT EXISTS "image_id" bigint;
DO $$ BEGIN
  ALTER TABLE "banners" ADD CONSTRAINT "banners_image_id_foreign" FOREIGN KEY ("image_id") REFERENCES "media_files"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "popup_images" ADD CONSTRAINT "popup_images_image_id_foreign" FOREIGN KEY ("image_id") REFERENCES "media_files"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "banners_image_id_index" ON "banners" ("image_id");
CREATE INDEX IF NOT EXISTS "popup_images_image_id_index" ON "popup_images" ("image_id");
