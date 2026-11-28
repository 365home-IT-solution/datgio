-- Chính sách thời tiết như 365sport: chỉ sân ngoài trời (cờ `is_outdoor` của loại sân) và admin xử lý từng đơn. Gỡ sự kiện
-- thời tiết và lựa chọn tự phục vụ của khách.
ALTER TABLE "sport_categories" ADD COLUMN IF NOT EXISTS "is_outdoor" boolean NOT NULL DEFAULT false;
DROP TABLE IF EXISTS "court_weather_events";
