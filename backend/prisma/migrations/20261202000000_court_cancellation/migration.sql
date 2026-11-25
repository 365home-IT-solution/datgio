-- Chính sách huỷ, yêu cầu huỷ và hoàn tiền của đơn đặt sân (theo OrderCancelRequestService / OrderCancellationService của 365sport).

-- 1. Mốc hoàn tiền của chi nhánh (sân thể thao): [{ "hoursBefore": 24, "refundPercent": 100 }, ...]. Trống = mặc định 70%.
ALTER TABLE "courts" ADD COLUMN IF NOT EXISTS "cancellation_tiers" jsonb;
COMMENT ON COLUMN "courts"."cancellation_tiers" IS 'Mốc hoàn tiền khi khách huỷ: [{hoursBefore, refundPercent}]; chọn mốc hoursBefore lớn nhất còn thoả; trống = hoàn 70%';

-- 2. Yêu cầu huỷ của khách: admin duyệt hoặc từ chối
ALTER TABLE "court_bookings"
  ADD COLUMN IF NOT EXISTS "cancel_request_status" varchar(10),
  ADD COLUMN IF NOT EXISTS "cancel_requested_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "cancel_request_reason" varchar(500),
  ADD COLUMN IF NOT EXISTS "cancel_request_reviewed_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "cancel_request_reviewed_by" varchar(40),
  ADD COLUMN IF NOT EXISTS "cancel_request_note" varchar(500);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'court_bookings_cancel_request_status_check' AND conrelid = 'court_bookings'::regclass
  ) THEN
    ALTER TABLE "court_bookings"
      ADD CONSTRAINT "court_bookings_cancel_request_status_check"
      CHECK ("cancel_request_status" IS NULL OR "cancel_request_status" IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "court_bookings_cancel_request_index" ON "court_bookings" ("cancel_request_status") WHERE "cancel_request_status" = 'pending';
COMMENT ON COLUMN "court_bookings"."cancel_request_status" IS 'pending (chờ duyệt), approved, rejected; trống = chưa từng gửi yêu cầu huỷ';

-- 3. Khoản hoàn chờ xử lý chưa có hình thức hoàn (tiền mặt hay chuyển khoản) nên `method` được phép trống
ALTER TABLE "court_booking_payments" ALTER COLUMN "method" DROP NOT NULL;
COMMENT ON COLUMN "court_booking_payments"."method" IS 'Hình thức; khoản hoàn chờ xử lý (kind = refund, status = pending) chưa có';
