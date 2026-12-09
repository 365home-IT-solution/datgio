-- Mẫu giá (Price Template của 365sport): bộ cột giá + khung giờ dựng sẵn để áp vào bảng giá của sân. Mẫu hệ thống
-- (partner_id rỗng) dùng chung, mẫu của đối tác chỉ đối tác đó dùng. Áp mẫu chép giá xuống bảng giá của sân; sửa mẫu về
-- sau không đổi sân đã áp.
CREATE TABLE IF NOT EXISTS "court_price_templates" (
  "id"                 bigserial PRIMARY KEY,
  "partner_id"         uuid,
  "source_template_id" bigint,
  "name"               varchar(255) NOT NULL,
  "note"               text,
  "is_active"          boolean NOT NULL DEFAULT true,
  "sort_order"         integer NOT NULL DEFAULT 0,
  "columns"            jsonb NOT NULL,
  "rows"               jsonb NOT NULL,
  "created_by"         uuid,
  "created_at"         timestamptz(6),
  "updated_at"         timestamptz(6),
  CONSTRAINT "court_price_templates_partner_id_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_price_templates_source_foreign" FOREIGN KEY ("source_template_id") REFERENCES "court_price_templates" ("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "court_price_templates_partner_index" ON "court_price_templates" ("partner_id", "is_active");
COMMENT ON TABLE "court_price_templates" IS 'Mẫu giá: cột giá và khung giờ dựng sẵn (jsonb, cùng dạng bảng giá của sân) để áp vào sân';

-- Nhật ký đổi giá (price_board_price_logs của 365sport): mỗi lần bảng giá của một sân đổi thật sự thì ghi giá trước và
-- sau (sửa tay, áp mẫu); bảng giá nâng cao đổi thì ghi một dòng chú thích (giá thật tính lúc báo giá nên không có trước/sau).
-- `court_id`, `unit_id` không khoá ngoại để nhật ký còn sau khi sân hoặc sân chơi bị xoá.
CREATE TABLE IF NOT EXISTS "court_price_logs" (
  "id"            bigserial PRIMARY KEY,
  "court_id"      bigint,
  "unit_id"       bigint,
  "board_id"      bigint,
  "source"        varchar(10) NOT NULL,
  "note"          text,
  "old_table"     jsonb,
  "new_table"     jsonb,
  "changed_by"    uuid,
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_price_logs_source_check" CHECK ("source" IN ('manual', 'template', 'board'))
);
CREATE INDEX IF NOT EXISTS "court_price_logs_court_index" ON "court_price_logs" ("court_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "court_price_logs_created_index" ON "court_price_logs" ("created_at" DESC);
COMMENT ON TABLE "court_price_logs" IS 'Nhật ký đổi giá: bảng giá của sân trước/sau mỗi lần đổi, và thay đổi bảng giá nâng cao';
COMMENT ON COLUMN "court_price_logs"."unit_id" IS 'Rỗng = bảng giá chung của sân; có giá trị = bảng giá riêng của sân chơi đó';
