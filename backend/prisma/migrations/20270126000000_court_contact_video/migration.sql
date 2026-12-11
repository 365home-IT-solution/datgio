-- Thông tin liên hệ và video của sân (wifi, hotline, link bản đồ, video giới thiệu)
ALTER TABLE "courts"
  ADD COLUMN "wifi" VARCHAR(100),
  ADD COLUMN "hotline" VARCHAR(255),
  ADD COLUMN "video_url" VARCHAR(1000),
  ADD COLUMN "video_ratio" VARCHAR(10),
  ADD COLUMN "video_title" VARCHAR(200);
