-- media_folders: tên hiển thị (có dấu, tuỳ ý) tách khỏi `name` (đoạn đường dẫn không dấu, dùng trong URL ảnh).
-- Viết để chạy lại không lỗi vì database nhập từ bản dump có thể đã có cột.

ALTER TABLE "media_folders"
  ADD COLUMN IF NOT EXISTS "label" varchar(255);

COMMENT ON COLUMN "media_folders"."label" IS 'Tên hiển thị của thư mục (vd "Phòng Deluxe"); name là đoạn đường dẫn không dấu (vd "phong-deluxe")';
