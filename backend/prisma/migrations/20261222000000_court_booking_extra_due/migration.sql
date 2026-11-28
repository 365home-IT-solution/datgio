-- Hạn của mã QR cho khoản phát sinh khi khách tự đặt thêm vào đơn đã thanh toán (15 phút, như `extra_charge` của 365sport)
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "extra_due_at" timestamptz(6);
