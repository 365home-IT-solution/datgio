-- Liên kết sân thể thao với đối tác, để đặt sân theo luồng của 365sport: Đối tác → Chi nhánh (sân thể thao) → Sân (sân chơi).
-- Cho phép trống: sân chưa gán đối tác vẫn dùng bình thường; đối tác bị xoá thì sân quay về "chưa gán".
ALTER TABLE "courts" ADD COLUMN IF NOT EXISTS "partner_id" uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'courts_partner_id_foreign' AND conrelid = 'courts'::regclass
  ) THEN
    ALTER TABLE "courts"
      ADD CONSTRAINT "courts_partner_id_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "courts_partner_id_index" ON "courts" ("partner_id");
COMMENT ON COLUMN "courts"."partner_id" IS 'Đối tác sở hữu sân thể thao (chi nhánh); trống = chưa gán đối tác';
