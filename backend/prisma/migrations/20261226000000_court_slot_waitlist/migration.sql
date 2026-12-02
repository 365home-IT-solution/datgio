-- Danh sách chờ (như `slot_waitlists` của 365sport): khách đăng ký "báo khi có chỗ trống" cho một khung giờ của một sân chơi
-- trong một ngày; được báo một lần khi khung giờ được nhả (đơn huỷ, hết hạn, đổi giờ, xoá).
CREATE TABLE IF NOT EXISTS "court_slot_waitlists" (
  "id"           bigserial PRIMARY KEY,
  "customer_id"  uuid NOT NULL,
  "unit_id"      bigint NOT NULL,
  "slot_date"    date NOT NULL,
  "time_slot_id" bigint NOT NULL,
  "notified_at"  timestamptz(6),
  "created_at"   timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_slot_waitlists_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_slot_waitlists_unit_foreign" FOREIGN KEY ("unit_id") REFERENCES "court_units" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_slot_waitlists_slot_foreign" FOREIGN KEY ("time_slot_id") REFERENCES "court_time_slots" ("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "court_slot_waitlists_lookup_index" ON "court_slot_waitlists" ("unit_id", "slot_date", "time_slot_id", "notified_at");
CREATE INDEX IF NOT EXISTS "court_slot_waitlists_customer_index" ON "court_slot_waitlists" ("customer_id", "notified_at");

-- Thông báo không gắn đơn (báo có chỗ trống): booking_id được để trống
ALTER TABLE "court_booking_notifications" ALTER COLUMN "booking_id" DROP NOT NULL;
