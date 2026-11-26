-- Vệ sinh và dọn sân: sân chơi được đánh dấu cần dọn sau mỗi đơn trả sân, nhân viên xác nhận đã dọn.

ALTER TABLE "court_units" ADD COLUMN IF NOT EXISTS "cleaning_status" varchar(10) NOT NULL DEFAULT 'clean';
ALTER TABLE "court_units" ADD COLUMN IF NOT EXISTS "cleaning_marked_at" timestamptz(6);
ALTER TABLE "court_units" ADD COLUMN IF NOT EXISTS "cleaned_at" timestamptz(6);
ALTER TABLE "court_units" ADD COLUMN IF NOT EXISTS "cleaned_by" varchar(40);

ALTER TABLE "court_units"
  ADD CONSTRAINT "court_units_cleaning_status_check" CHECK ("cleaning_status" IN ('clean', 'dirty'));

CREATE INDEX IF NOT EXISTS "court_units_cleaning_status_index" ON "court_units" ("cleaning_status");

COMMENT ON COLUMN "court_units"."cleaning_status" IS 'clean = sạch, dirty = cần dọn (sau đơn trả sân hoặc do nhân viên đánh dấu)';
COMMENT ON COLUMN "court_units"."cleaned_by" IS 'Mã nhân viên xác nhận đã dọn, hoặc system';
