-- Mô hình giá theo khung giờ cố định của 365sport (time_slots + room_time_slots): khách chọn một khung giờ có sẵn của sân chơi,
-- giá là giá của khung, không nhân phút, không có cột giá phụ hay bảng giá chung. Thay cho bảng giá theo hàng và cột.
CREATE TABLE IF NOT EXISTS "court_time_slots" (
  "id"           bigserial PRIMARY KEY,
  "partner_id"   uuid,
  "start_minute" smallint NOT NULL,
  "end_minute"   smallint NOT NULL,
  "label"        varchar(100),
  "created_at"   timestamptz(6),
  "updated_at"   timestamptz(6),
  CONSTRAINT "court_time_slots_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_time_slots_range_check" CHECK ("start_minute" >= 0 AND "start_minute" < 1440 AND "end_minute" > "start_minute" AND "end_minute" <= 2880)
);
-- Khung hệ thống (partner_id rỗng) và khung của từng đối tác đều không trùng giờ
CREATE UNIQUE INDEX IF NOT EXISTS "court_time_slots_unique" ON "court_time_slots" (COALESCE("partner_id"::text, ''), "start_minute", "end_minute");

CREATE TABLE IF NOT EXISTS "court_unit_slots" (
  "id"                     bigserial PRIMARY KEY,
  "unit_id"                bigint NOT NULL,
  "time_slot_id"           bigint NOT NULL,
  "price"                  bigint NOT NULL,
  "blocked_dates"          jsonb NOT NULL DEFAULT '[]'::jsonb,
  "created_at"             timestamptz(6),
  "updated_at"             timestamptz(6),
  CONSTRAINT "court_unit_slots_unit_foreign" FOREIGN KEY ("unit_id") REFERENCES "court_units" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_unit_slots_slot_foreign" FOREIGN KEY ("time_slot_id") REFERENCES "court_time_slots" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_unit_slots_price_check" CHECK ("price" >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_unit_slots_unique" ON "court_unit_slots" ("unit_id", "time_slot_id");

-- Khung giờ đã đặt nhớ khung nào của sân chơi (giá đã chốt nằm ở `price`)
ALTER TABLE "court_booking_slots" ADD COLUMN IF NOT EXISTS "time_slot_id" bigint;

-- Bảng giá nâng cao: điều chỉnh chỉ áp cho các khung giờ chỉ định (adjustment_timeslot_ids); bỏ chế độ bộ giá riêng và khoảng giờ
ALTER TABLE "court_price_boards" ADD COLUMN IF NOT EXISTS "timeslot_ids" jsonb;
ALTER TABLE "court_price_boards" DROP COLUMN IF EXISTS "ranges";
ALTER TABLE "court_price_boards" DROP CONSTRAINT IF EXISTS "court_price_boards_pricing_mode_check";
ALTER TABLE "court_price_boards" DROP COLUMN IF EXISTS "pricing_mode";
ALTER TABLE "court_price_boards" DROP COLUMN IF EXISTS "sheet";

-- Mẫu giá: danh sách khung giờ và giá (thay cho cột và hàng)
ALTER TABLE "court_price_templates" ADD COLUMN IF NOT EXISTS "slots" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "court_price_templates" DROP COLUMN IF EXISTS "columns";
ALTER TABLE "court_price_templates" DROP COLUMN IF EXISTS "rows";

-- Nhật ký đổi giá: danh sách khung giờ trước và sau
ALTER TABLE "court_price_logs" ADD COLUMN IF NOT EXISTS "old_slots" jsonb;
ALTER TABLE "court_price_logs" ADD COLUMN IF NOT EXISTS "new_slots" jsonb;
ALTER TABLE "court_price_logs" DROP COLUMN IF EXISTS "old_table";
ALTER TABLE "court_price_logs" DROP COLUMN IF EXISTS "new_table";

-- Bảng giá theo hàng và cột không còn dùng
ALTER TABLE "court_booking_slots" DROP COLUMN IF EXISTS "price_column_id";
DROP TABLE IF EXISTS "court_price_cells";
DROP TABLE IF EXISTS "court_price_rows";
DROP TABLE IF EXISTS "court_price_columns";
DROP TABLE IF EXISTS "court_price_tables";
ALTER TABLE "court_units" DROP COLUMN IF EXISTS "price_mode";
