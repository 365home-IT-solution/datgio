-- media_folders: thêm cột disk (public / private) và nạp sẵn các thư mục gốc theo loại tệp.
-- Viết để chạy lại không lỗi (IF NOT EXISTS, chỉ chèn thư mục chưa có) vì database nhập từ bản dump có thể đã có sẵn.

ALTER TABLE "media_folders"
  ADD COLUMN IF NOT EXISTS "disk" varchar(50) DEFAULT 'public' NOT NULL;

COMMENT ON COLUMN "media_folders"."disk" IS 'public: ảnh công khai (hiển thị qua media.365home.vn); private: giấy tờ, hợp đồng (chỉ xem qua backend)';

INSERT INTO "media_folders" ("name", "sort_order", "disk", "created_at", "updated_at")
SELECT v."name", v."sort_order", v."disk", NOW(), NOW()
FROM (VALUES
  ('rooms', 1, 'public'),
  ('posts', 2, 'public'),
  ('amenities', 3, 'public'),
  ('services', 4, 'public'),
  ('banners', 5, 'public'),
  ('avatars', 6, 'public'),
  ('kyc', 7, 'private'),
  ('contracts', 8, 'private'),
  ('legal', 9, 'private'),
  ('other', 10, 'public')
) AS v("name", "sort_order", "disk")
WHERE NOT EXISTS (
  SELECT 1 FROM "media_folders" mf WHERE mf."name" = v."name" AND mf."parent_id" IS NULL
);
