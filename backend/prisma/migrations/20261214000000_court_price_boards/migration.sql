-- Bảng giá nâng cao (Price Board của 365sport, giai đoạn 2): điều chỉnh giá theo khoảng ngày, thứ và độ ưu tiên.
-- Khi báo giá, bảng thắng của (sân chơi, ngày) được chọn theo: độ ưu tiên cao hơn, rồi phạm vi hẹp hơn (sân chơi > chi
-- nhánh > đối tác), rồi ngày bắt đầu mới hơn, rồi mã lớn hơn; không cộng dồn nhiều bảng. Giá được tính tại lúc báo giá
-- (không ghi đè xuống bảng giá gốc).

CREATE TABLE IF NOT EXISTS "court_price_boards" (
  "id"               bigserial PRIMARY KEY,
  "name"             varchar(255) NOT NULL,
  "note"             text,
  "preset_code"      varchar(30),
  "scope"            varchar(8) NOT NULL,
  "partner_id"       uuid,
  "start_date"       date,
  "end_date"         date,
  "weekdays"         smallint,
  "priority"         smallint NOT NULL DEFAULT 0,
  "is_active"        boolean NOT NULL DEFAULT false,
  "adjustment_type"  varchar(10) NOT NULL,
  "adjustment_value" numeric(12, 2) NOT NULL,
  "ranges"           jsonb,
  "created_by"       uuid,
  "created_at"       timestamptz(6),
  "updated_at"       timestamptz(6),
  CONSTRAINT "court_price_boards_scope_check" CHECK ("scope" IN ('units', 'courts', 'partner')),
  CONSTRAINT "court_price_boards_type_check" CHECK ("adjustment_type" IN ('percentage', 'fixed')),
  CONSTRAINT "court_price_boards_priority_check" CHECK ("priority" BETWEEN 0 AND 100),
  CONSTRAINT "court_price_boards_dates_check" CHECK ("start_date" IS NULL OR "end_date" IS NULL OR "start_date" <= "end_date"),
  CONSTRAINT "court_price_boards_weekdays_check" CHECK ("weekdays" IS NULL OR "weekdays" BETWEEN 1 AND 127),
  CONSTRAINT "court_price_boards_partner_check" CHECK ("scope" <> 'partner' OR "partner_id" IS NOT NULL),
  CONSTRAINT "court_price_boards_partner_id_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "court_price_board_targets" (
  "id"       bigserial PRIMARY KEY,
  "board_id" bigint NOT NULL,
  "court_id" bigint,
  "unit_id"  bigint,
  CONSTRAINT "court_price_board_targets_one_check" CHECK (("court_id" IS NOT NULL)::int + ("unit_id" IS NOT NULL)::int = 1),
  CONSTRAINT "court_price_board_targets_board_id_foreign" FOREIGN KEY ("board_id") REFERENCES "court_price_boards" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_price_board_targets_court_id_foreign" FOREIGN KEY ("court_id") REFERENCES "courts" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_price_board_targets_unit_id_foreign" FOREIGN KEY ("unit_id") REFERENCES "court_units" ("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "court_price_boards_active_index" ON "court_price_boards" ("is_active", "scope");
CREATE INDEX IF NOT EXISTS "court_price_board_targets_board_index" ON "court_price_board_targets" ("board_id");
CREATE INDEX IF NOT EXISTS "court_price_board_targets_court_index" ON "court_price_board_targets" ("court_id");
CREATE INDEX IF NOT EXISTS "court_price_board_targets_unit_index" ON "court_price_board_targets" ("unit_id");

COMMENT ON COLUMN "court_price_boards"."weekdays" IS 'Mặt nạ bit các thứ áp dụng (bit 0 = Thứ 2 … bit 6 = Chủ nhật); rỗng = mọi ngày';
COMMENT ON COLUMN "court_price_boards"."ranges" IS 'Chỉ điều chỉnh các khoảng giờ này: [{"startMinute":600,"endMinute":900}]; rỗng = mọi khung giờ';
COMMENT ON COLUMN "court_price_boards"."preset_code" IS 'Mẫu có sẵn đã dùng để tạo (weekend, holiday, low_hours, opening)';
