-- Ảnh tuỳ chọn của danh mục sân (môn thể thao), chọn từ thư viện media.
-- Viết để chạy lại không lỗi (IF NOT EXISTS / kiểm tra ràng buộc có sẵn).

ALTER TABLE "sport_categories"
  ADD COLUMN IF NOT EXISTS "image_id" bigint;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sport_categories_image_id_foreign'
      AND conrelid = 'sport_categories'::regclass
  ) THEN
    ALTER TABLE "sport_categories"
      ADD CONSTRAINT "sport_categories_image_id_foreign"
      FOREIGN KEY ("image_id") REFERENCES "media_files" ("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "sport_categories_image_id_index" ON "sport_categories" ("image_id");

COMMENT ON COLUMN "sport_categories"."image_id" IS 'Ảnh của danh mục (media_files), tuỳ chọn; xoá ảnh khỏi thư viện thì về trống';
