-- Đội nhóm của khách như Team, TeamMember, TeamMessage của 365sport: khách tạo nhóm, người khác vào bằng mã nhóm (xin vào,
-- trưởng nhóm duyệt) hoặc được trưởng nhóm mời theo số điện thoại (người được mời đồng ý). Trưởng nhóm ngầm định qua
-- leader_customer_id, không có dòng trong team_members.
CREATE TABLE IF NOT EXISTS "teams" (
  "id"                 bigserial PRIMARY KEY,
  "leader_customer_id" uuid NOT NULL,
  "code"               varchar(8) NOT NULL,
  "name"               varchar(100) NOT NULL,
  "description"        varchar(500),
  "status"             varchar(10) NOT NULL DEFAULT 'active',
  "disbanded_at"       timestamptz(6),
  "created_at"         timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"         timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "teams_leader_foreign" FOREIGN KEY ("leader_customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "teams_code_unique" UNIQUE ("code"),
  CONSTRAINT "teams_status_check" CHECK ("status" IN ('active', 'disbanded'))
);
CREATE INDEX IF NOT EXISTS "teams_leader_index" ON "teams" ("leader_customer_id");

-- pending = xin vào bằng mã, chờ duyệt; invited = được mời, chờ đồng ý; approved = thành viên; rejected / declined = bị từ chối / từ chối
CREATE TABLE IF NOT EXISTS "team_members" (
  "id"                     bigserial PRIMARY KEY,
  "team_id"                bigint NOT NULL,
  "customer_id"            uuid NOT NULL,
  "status"                 varchar(10) NOT NULL DEFAULT 'pending',
  "invited_by_customer_id" uuid,
  "requested_at"           timestamptz(6),
  "decided_at"             timestamptz(6),
  "created_at"             timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"             timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "team_members_team_foreign" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "team_members_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "team_members_unique" UNIQUE ("team_id", "customer_id"),
  CONSTRAINT "team_members_status_check" CHECK ("status" IN ('pending', 'invited', 'approved', 'rejected', 'declined'))
);
CREATE INDEX IF NOT EXISTS "team_members_customer_index" ON "team_members" ("customer_id", "status");

CREATE TABLE IF NOT EXISTS "team_messages" (
  "id"          bigserial PRIMARY KEY,
  "team_id"     bigint NOT NULL,
  "customer_id" uuid NOT NULL,
  "body"        text NOT NULL,
  "created_at"  timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "team_messages_team_foreign" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "team_messages_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "team_messages_team_index" ON "team_messages" ("team_id", "id");
