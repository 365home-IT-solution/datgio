-- media_files: thêm cột cho hệ thống upload (GĐ 1, bước 5 — xem "Upload ảnh và tài liệu" trong backend/README.md).
-- Bảng v3 đã có: id, uuid, disk, path (file gốc), file_name, original_name, mime_type, size, width, height,
-- alt_text, title, caption, conversions, checksum, uploaded_by, created_at, updated_at, deleted_at.

ALTER TABLE "media_files"
  ADD COLUMN "job_id" varchar(100),
  ADD COLUMN "folder" varchar(100),
  -- Dòng có sẵn (tải lên trước khi có hàng đợi) coi như đã xử lý xong; API upload đặt 'processing' khi tạo
  ADD COLUMN "status" varchar(10) DEFAULT 'completed' NOT NULL,
  ADD COLUMN "path_large" varchar(500),
  ADD COLUMN "path_medium" varchar(500),
  ADD COLUMN "path_thumb" varchar(500),
  ADD COLUMN "ocr_data" jsonb;

ALTER TABLE "media_files"
  ADD CONSTRAINT "media_files_status_check" CHECK ("status" IN ('processing', 'completed', 'failed')),
  -- Kết quả OCR (CCCD, hộ chiếu) là dữ liệu cá nhân: chỉ được nằm ở tệp trên disk bảo mật
  ADD CONSTRAINT "media_files_ocr_private_check" CHECK ("ocr_data" IS NULL OR "disk" = 'private');

CREATE UNIQUE INDEX "media_files_job_id_unique" ON "media_files" ("job_id");
CREATE INDEX "media_files_status_index" ON "media_files" ("status");
CREATE INDEX "media_files_disk_folder_index" ON "media_files" ("disk", "folder");

COMMENT ON COLUMN "media_files"."disk" IS 'public: ảnh công khai (phòng, bài viết, tiện ích, dịch vụ, banner); private: KYC, hợp đồng, giấy tờ pháp lý, file xuất';
COMMENT ON COLUMN "media_files"."job_id" IS 'Mã job BullMQ xử lý ảnh (nén WebP, cắt 3 cỡ); null với tệp không qua hàng đợi';
COMMENT ON COLUMN "media_files"."folder" IS 'Thư mục lưu trên disk theo loại: rooms, posts, amenities, services, banners, kyc, contracts, legal, exports';
COMMENT ON COLUMN "media_files"."status" IS 'processing: đang chờ / đang xử lý; completed: đã xong; failed: xử lý lỗi';
COMMENT ON COLUMN "media_files"."path_large" IS 'Bản WebP rộng 1200px (tương đối trên disk)';
COMMENT ON COLUMN "media_files"."path_medium" IS 'Bản WebP rộng 768px';
COMMENT ON COLUMN "media_files"."path_thumb" IS 'Bản WebP rộng 400px';
COMMENT ON COLUMN "media_files"."ocr_data" IS 'Kết quả quét QR / OCR giấy tờ (họ tên, số CCCD...): dữ liệu cá nhân, chỉ với disk private';
