-- Giảm giá khách quen riêng của từng đối tác (như `loyalty_discount_*` của 365sport).
-- NULL = chưa ghi đè, dùng cài đặt chung ở trang Cài đặt > Giảm giá khách quen.
ALTER TABLE "partners"
  ADD COLUMN "loyalty_discount_enabled" BOOLEAN,
  ADD COLUMN "loyalty_discount_rate_2nd_order" DECIMAL(5,2),
  ADD COLUMN "loyalty_discount_rate_3rd_plus" DECIMAL(5,2);
