-- Nhận sân và trả sân của đơn đặt sân (giống OrderLifecycleService của 365sport): thêm giờ trả sân và người thao tác.
-- `checked_in_at` đã có từ migration court_bookings. `checked_in_by`, `checked_out_by` là id người dùng (admin / nhân viên)
-- hoặc 'system'; chỉ để tra cứu nên không đặt khoá ngoại.
ALTER TABLE "court_bookings"
  ADD COLUMN IF NOT EXISTS "checked_out_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "checked_in_by" varchar(40),
  ADD COLUMN IF NOT EXISTS "checked_out_by" varchar(40);

COMMENT ON COLUMN "court_bookings"."checked_in_at" IS 'Giờ nhận sân (check-in); trống = chưa nhận sân';
COMMENT ON COLUMN "court_bookings"."checked_out_at" IS 'Giờ trả sân (check-out); đơn chuyển sang completed khi trả sân';
COMMENT ON COLUMN "court_bookings"."checked_in_by" IS 'Người thao tác nhận sân (id người dùng hoặc system)';
COMMENT ON COLUMN "court_bookings"."checked_out_by" IS 'Người thao tác trả sân (id người dùng hoặc system)';
