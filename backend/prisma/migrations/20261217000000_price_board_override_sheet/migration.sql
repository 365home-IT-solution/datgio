-- Bảng giá nâng cao chế độ ghi đè (pricing_mode = 'override' của 365sport): mang theo bộ giá riêng (cột giá + khung giờ
-- theo thứ). Trong ngày bảng thắng, bộ giá này thay hoàn toàn bảng giá của sân chơi. Chế độ điều chỉnh (adjust) vẫn dùng
-- adjustment_type / adjustment_value; bảng ghi đè lưu adjustment_type = 'fixed', adjustment_value = 0.
ALTER TABLE "court_price_boards"
  ADD COLUMN IF NOT EXISTS "pricing_mode" varchar(10) NOT NULL DEFAULT 'adjust',
  ADD COLUMN IF NOT EXISTS "sheet" jsonb;
ALTER TABLE "court_price_boards"
  DROP CONSTRAINT IF EXISTS "court_price_boards_pricing_mode_check";
ALTER TABLE "court_price_boards"
  ADD CONSTRAINT "court_price_boards_pricing_mode_check" CHECK ("pricing_mode" IN ('adjust', 'override'));
