-- Thông tin thêm của đơn tạo tại quầy: tên đội nhóm, mô tả và hoa hồng (phần trăm của tổng tiền cho người giới thiệu).

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "team_name" varchar(255);
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "description" text;
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "commission_percent" smallint;

ALTER TABLE "court_bookings"
  ADD CONSTRAINT "court_bookings_commission_percent_check" CHECK ("commission_percent" IS NULL OR "commission_percent" BETWEEN 0 AND 100);

COMMENT ON COLUMN "court_bookings"."team_name" IS 'Tên đội nhóm của khách (nếu có)';
COMMENT ON COLUMN "court_bookings"."commission_percent" IS 'Hoa hồng theo phần trăm tổng tiền; số tiền tính khi xem đơn';
