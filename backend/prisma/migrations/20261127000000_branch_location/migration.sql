-- Địa chỉ chi nhánh theo đơn vị hành chính hiện hành (sau sáp nhập 2025: Tỉnh/Thành phố → Phường/Xã, không còn cấp huyện).
-- Dữ liệu chọn từ API https://provinces.open-api.vn/api/v2/. Lưu cả mã (để lọc, tìm) và tên chụp lại (để hiển thị
-- không phụ thuộc API, vẫn đúng khi đơn vị hành chính đổi về sau). Không dùng các bảng cũ `provinces`, `wards`,
-- `province_branches` (dữ liệu trước sáp nhập). Viết để chạy lại không lỗi.

ALTER TABLE "branches"
  ADD COLUMN IF NOT EXISTS "province_code" integer,
  ADD COLUMN IF NOT EXISTS "province_name" varchar(100),
  ADD COLUMN IF NOT EXISTS "ward_code" integer,
  ADD COLUMN IF NOT EXISTS "ward_name" varchar(100),
  ADD COLUMN IF NOT EXISTS "address" varchar(255);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'branches_location_check' AND conrelid = 'branches'::regclass
  ) THEN
    ALTER TABLE "branches"
      ADD CONSTRAINT "branches_location_check" CHECK (
        ("province_code" IS NULL) = ("province_name" IS NULL)
        AND ("ward_code" IS NULL) = ("ward_name" IS NULL)
        AND ("ward_code" IS NULL OR "province_code" IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "branches_province_code_index" ON "branches" ("province_code");
CREATE INDEX IF NOT EXISTS "branches_ward_code_index" ON "branches" ("ward_code");

COMMENT ON COLUMN "branches"."province_code" IS 'Mã Tỉnh/Thành phố (provinces.open-api.vn v2, sau sáp nhập 2025)';
COMMENT ON COLUMN "branches"."province_name" IS 'Tên Tỉnh/Thành phố tại thời điểm chọn (vd "Thành phố Cần Thơ")';
COMMENT ON COLUMN "branches"."ward_code" IS 'Mã Phường/Xã (provinces.open-api.vn v2); chỉ có khi đã có tỉnh';
COMMENT ON COLUMN "branches"."ward_name" IS 'Tên Phường/Xã tại thời điểm chọn (vd "Phường An Bình")';
COMMENT ON COLUMN "branches"."address" IS 'Số nhà, tên đường (phần địa chỉ dưới cấp Phường/Xã)';
