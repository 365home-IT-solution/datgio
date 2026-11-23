-- media_files: cờ "đang được dùng" (để dọn ảnh rác) và lý do xử lý lỗi.
-- Ảnh gắn vào phòng, bài viết... qua media_attachments; SEO trang nằm ở seo_metas (không tạo bảng song song).

ALTER TABLE "media_files"
  ADD COLUMN "is_used" boolean DEFAULT false NOT NULL,
  ADD COLUMN "error_message" text;

-- Ảnh đã được gắn hoặc làm ảnh chia sẻ (og) từ trước phải đánh dấu đang dùng, tránh bị dọn nhầm
UPDATE "media_files" SET "is_used" = true
WHERE "id" IN (SELECT "media_file_id" FROM "media_attachments")
   OR "id" IN (SELECT "og_image_id" FROM "seo_metas" WHERE "og_image_id" IS NOT NULL);

CREATE INDEX "media_files_is_used_created_at_index" ON "media_files" ("is_used", "created_at");

COMMENT ON COLUMN "media_files"."is_used" IS 'true khi đã gắn vào phòng, bài viết... (media_attachments) hoặc làm ảnh chia sẻ; false: ảnh vừa tải lên chưa dùng, cronjob dọn khi quá hạn';
COMMENT ON COLUMN "media_files"."error_message" IS 'Lý do xử lý ảnh lỗi khi status = failed';

-- Ảnh đại diện: lấy nhanh ở trang danh sách, không cần JOIN media_attachments
ALTER TABLE "rooms"
  ADD COLUMN "thumbnail_id" bigint,
  ADD CONSTRAINT "rooms_thumbnail_id_foreign" FOREIGN KEY ("thumbnail_id") REFERENCES "media_files" ("id") ON DELETE SET NULL;
CREATE INDEX "rooms_thumbnail_id_index" ON "rooms" ("thumbnail_id");

ALTER TABLE "posts"
  ADD COLUMN "featured_image_id" bigint,
  ADD CONSTRAINT "posts_featured_image_id_foreign" FOREIGN KEY ("featured_image_id") REFERENCES "media_files" ("id") ON DELETE SET NULL;
CREATE INDEX "posts_featured_image_id_index" ON "posts" ("featured_image_id");

COMMENT ON COLUMN "rooms"."thumbnail_id" IS 'Ảnh đại diện (ảnh đầu của bộ gallery)';
COMMENT ON COLUMN "posts"."featured_image_id" IS 'Ảnh đại diện bài viết';
