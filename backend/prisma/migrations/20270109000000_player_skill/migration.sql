-- Trình độ người chơi theo từng môn như PlayerSkillLevel của 365sport: khách tự khai (source = self) hoặc nhân viên sân đánh
-- giá, xác nhận (source = staff). sport_type = 'general' là trình độ chung. Bảng log giữ lịch sử thay đổi.
CREATE TABLE IF NOT EXISTS "player_skill_levels" (
  "id"                      bigserial PRIMARY KEY,
  "customer_id"             uuid NOT NULL,
  "sport_type"              varchar(100) NOT NULL DEFAULT 'general',
  "level"                   varchar(30) NOT NULL,
  "source"                  varchar(10) NOT NULL DEFAULT 'self',
  "assessed_by"             uuid,
  "assessed_at"             timestamptz(6),
  "note"                    varchar(500),
  "assessment_requested_at" timestamptz(6),
  "created_at"              timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"              timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "player_skill_levels_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "player_skill_levels_unique" UNIQUE ("customer_id", "sport_type")
);
CREATE INDEX IF NOT EXISTS "player_skill_levels_level_index" ON "player_skill_levels" ("level");

CREATE TABLE IF NOT EXISTS "player_skill_level_logs" (
  "id"          bigserial PRIMARY KEY,
  "customer_id" uuid NOT NULL,
  "sport_type"  varchar(100) NOT NULL DEFAULT 'general',
  "from_level"  varchar(30),
  "to_level"    varchar(30),
  "source"      varchar(10) NOT NULL DEFAULT 'self',
  "changed_by"  uuid,
  "note"        varchar(500),
  "created_at"  timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "player_skill_level_logs_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "player_skill_level_logs_customer_index" ON "player_skill_level_logs" ("customer_id");

-- Trình độ theo môn dạng {môn: trình độ}, đồng bộ từ bảng trên để các màn đọc nhanh (cột skill_level là trình độ chung)
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "sport_levels" jsonb;
