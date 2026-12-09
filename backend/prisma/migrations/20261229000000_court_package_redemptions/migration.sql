-- Nhật ký trừ buổi của gói nhiều buổi (như `package_redemptions` của 365sport): mỗi khung giờ do gói chi trả là một dòng; huỷ
-- đơn thì đánh dấu đã hoàn (`refunded_at`) và trả lại buổi cho gói.
CREATE TABLE IF NOT EXISTS "court_package_redemptions" (
  "id"          bigserial PRIMARY KEY,
  "package_id"  bigint NOT NULL,
  "booking_id"  bigint NOT NULL,
  "slot_id"     bigint,
  "redeemed_at" timestamptz(6) NOT NULL DEFAULT now(),
  "refunded_at" timestamptz(6),
  CONSTRAINT "court_package_redemptions_package_foreign" FOREIGN KEY ("package_id") REFERENCES "court_customer_packages" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_package_redemptions_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings" ("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "court_package_redemptions_booking_index" ON "court_package_redemptions" ("booking_id", "refunded_at");
CREATE INDEX IF NOT EXISTS "court_package_redemptions_package_index" ON "court_package_redemptions" ("package_id");
