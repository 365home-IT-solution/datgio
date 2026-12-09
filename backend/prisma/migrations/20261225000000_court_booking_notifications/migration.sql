-- Thông báo trong ứng dụng cho đơn đặt sân (nhắc nhận sân, nhắc hết hạn thanh toán), do vòng đời đơn tự tạo. Mỗi loại chỉ một
-- thông báo cho mỗi đơn nên tác vụ chạy lặp không gửi trùng.
CREATE TABLE IF NOT EXISTS "court_booking_notifications" (
  "id"          bigserial PRIMARY KEY,
  "booking_id"  bigint NOT NULL,
  "customer_id" uuid,
  "buyer_phone" varchar(20) NOT NULL,
  "kind"        varchar(30) NOT NULL,
  "title"       varchar(255) NOT NULL,
  "body"        text NOT NULL,
  "created_at"  timestamptz(6) NOT NULL DEFAULT now(),
  "read_at"     timestamptz(6),
  CONSTRAINT "court_booking_notifications_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_booking_notifications_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_booking_notifications_unique" ON "court_booking_notifications" ("booking_id", "kind");
CREATE INDEX IF NOT EXISTS "court_booking_notifications_customer_index" ON "court_booking_notifications" ("customer_id", "created_at");
CREATE INDEX IF NOT EXISTS "court_booking_notifications_phone_index" ON "court_booking_notifications" ("buyer_phone", "created_at");
