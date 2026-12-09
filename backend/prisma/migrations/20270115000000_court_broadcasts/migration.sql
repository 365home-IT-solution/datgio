-- Thông báo gửi hàng loạt của admin như NotificationFcm của 365sport ("Push Notification"): soạn tiêu đề và nội dung,
-- chọn gửi tất cả khách đang hoạt động hoặc theo danh sách số điện thoại, gửi ngay hoặc hẹn giờ. Mỗi người nhận có một dòng
-- trong hộp thư `court_booking_notifications` (không gắn đơn). Kênh đẩy Firebase cần khoá của người dùng nên chưa gắn vào.
CREATE TABLE IF NOT EXISTS "court_broadcasts" (
  "id"            bigserial PRIMARY KEY,
  "title"         varchar(255) NOT NULL,
  "body"          varchar(1000) NOT NULL,
  "audience"      varchar(10) NOT NULL,
  "phones"        jsonb,
  "scheduled_at"  timestamptz(6),
  "sent_at"       timestamptz(6),
  "status"        varchar(10) NOT NULL DEFAULT 'scheduled',
  "sent_count"    integer NOT NULL DEFAULT 0,
  "missing_count" integer NOT NULL DEFAULT 0,
  "created_by"    varchar(36),
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_broadcasts_audience_check" CHECK ("audience" IN ('all', 'phones')),
  CONSTRAINT "court_broadcasts_status_check" CHECK ("status" IN ('scheduled', 'sent', 'cancelled'))
);
CREATE INDEX IF NOT EXISTS "court_broadcasts_due_index" ON "court_broadcasts" ("status", "scheduled_at");

ALTER TABLE "court_booking_notifications" ADD COLUMN IF NOT EXISTS "broadcast_id" bigint;
CREATE INDEX IF NOT EXISTS "court_booking_notifications_broadcast_index" ON "court_booking_notifications" ("broadcast_id");
