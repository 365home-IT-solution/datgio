-- IP trình duyệt tạo đơn mua gói, để giới hạn tạo đơn theo IP như BookingRateLimiter của 365sport (đơn đặt sân và đơn mua
-- gói tính chung, vì bản cũ để cả hai trong bảng orders).
ALTER TABLE "court_package_orders" ADD COLUMN IF NOT EXISTS "creator_ip" varchar(45);
CREATE INDEX IF NOT EXISTS "court_package_orders_creator_ip_index" ON "court_package_orders" ("creator_ip");
