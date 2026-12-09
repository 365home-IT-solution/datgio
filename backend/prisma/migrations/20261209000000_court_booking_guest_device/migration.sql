-- Khách vãng lai đặt sân không đăng nhập: lưu token thiết bị (FCM) của đơn để gửi thông báo về trạng thái đơn ở bước
-- thông báo đa kênh. Đơn của khách vãng lai không gắn tài khoản (`customer_id` rỗng) và tra cứu bằng mã đơn kèm số điện thoại.

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "guest_device_token" varchar(255);

COMMENT ON COLUMN "court_bookings"."guest_device_token" IS 'Token thiết bị của khách vãng lai để gửi thông báo (chưa dùng đến khi làm thông báo đa kênh)';
