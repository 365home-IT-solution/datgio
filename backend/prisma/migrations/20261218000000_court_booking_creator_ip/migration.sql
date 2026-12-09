-- IP trình duyệt của người tạo đơn (như Order.creator_ip của 365sport): dùng để giới hạn đặt liên tục (tối đa 3 đơn chờ cùng
-- lúc và cách nhau 20 giây), không dựa vào số điện thoại vì đặt sân không xác minh OTP.
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "creator_ip" varchar(45);
CREATE INDEX IF NOT EXISTS "court_bookings_creator_ip_index" ON "court_bookings" ("creator_ip", "created_at");
