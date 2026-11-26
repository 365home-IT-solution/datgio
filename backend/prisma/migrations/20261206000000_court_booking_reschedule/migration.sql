-- Đổi giờ / đổi sân của đơn đặt sân: đếm số lần đã đổi (khách tự đổi tối đa 1 lần) và ghi lúc đổi gần nhất.
-- Khung giờ cũ được chuyển sang `cancelled` và khung giờ mới thêm vào cùng đơn, nên lịch sử vẫn còn.

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "reschedule_count" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "rescheduled_at" timestamptz;

COMMENT ON COLUMN "court_bookings"."reschedule_count" IS 'Số lần đơn đã được đổi giờ hoặc đổi sân';
COMMENT ON COLUMN "court_bookings"."rescheduled_at" IS 'Lần đổi giờ hoặc đổi sân gần nhất';
