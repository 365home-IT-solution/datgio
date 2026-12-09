-- Nhãn cho khung giờ của bảng giá sân (vd "Ca sáng", "Giờ cao điểm", "Ca đêm"): để admin nhìn là biết khung giờ nào.
-- Cột có thể rỗng nên các bảng giá đã có vẫn dùng bình thường.

ALTER TABLE "court_price_rows" ADD COLUMN IF NOT EXISTS "label" varchar(100);

COMMENT ON COLUMN "court_price_rows"."label" IS 'Nhãn khung giờ (tuỳ chọn), vd Ca sáng, Giờ cao điểm';
