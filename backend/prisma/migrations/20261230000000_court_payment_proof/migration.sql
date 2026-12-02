-- Biên lai chuyển khoản (như `payment_proof` và `bank_transfer_status` của 365sport): khách tải ảnh biên lai cho đơn chờ thanh
-- toán, admin duyệt hoặc từ chối. Ảnh lưu riêng tư, không có URL công khai.
ALTER TABLE "court_bookings"
  ADD COLUMN IF NOT EXISTS "payment_proof"        varchar(100),
  ADD COLUMN IF NOT EXISTS "bank_transfer_status" varchar(10),
  ADD COLUMN IF NOT EXISTS "proof_uploaded_at"    timestamptz(6);
