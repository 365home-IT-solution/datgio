-- Giải đấu như Tournament, TournamentTeam, TournamentMatch của 365sport: các đội (bảng teams) đăng ký, admin duyệt và ghi nhận
-- đã thu lệ phí, rồi xếp trận và nhập tỉ số.
CREATE TABLE IF NOT EXISTS "tournaments" (
  "id"                    bigserial PRIMARY KEY,
  "partner_id"            uuid,
  "title"                 varchar(150) NOT NULL,
  "description"           text,
  "location"              varchar(255),
  "banner"                varchar(500),
  "start_date"            date NOT NULL,
  "end_date"              date NOT NULL,
  "registration_deadline" date NOT NULL,
  "max_teams"             integer NOT NULL DEFAULT 16,
  "entry_fee"             bigint NOT NULL DEFAULT 0,
  "prize_info"            varchar(500),
  "status"                varchar(10) NOT NULL DEFAULT 'draft',
  "created_at"            timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"            timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "tournaments_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE SET NULL,
  CONSTRAINT "tournaments_status_check" CHECK ("status" IN ('draft', 'open', 'ongoing', 'finished', 'cancelled'))
);
CREATE INDEX IF NOT EXISTS "tournaments_status_index" ON "tournaments" ("status");

CREATE TABLE IF NOT EXISTS "tournament_teams" (
  "id"            bigserial PRIMARY KEY,
  "tournament_id" bigint NOT NULL,
  "team_id"       bigint NOT NULL,
  "registered_by" uuid,
  "status"        varchar(10) NOT NULL DEFAULT 'pending',
  "fee_paid"      boolean NOT NULL DEFAULT false,
  "note"          varchar(255),
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "tournament_teams_tournament_foreign" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE,
  CONSTRAINT "tournament_teams_team_foreign" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "tournament_teams_unique" UNIQUE ("tournament_id", "team_id"),
  CONSTRAINT "tournament_teams_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected'))
);

CREATE TABLE IF NOT EXISTS "tournament_matches" (
  "id"            bigserial PRIMARY KEY,
  "tournament_id" bigint NOT NULL,
  "round"         varchar(50),
  "team_a_id"     bigint NOT NULL,
  "team_b_id"     bigint NOT NULL,
  "scheduled_at"  timestamptz(6),
  "venue"         varchar(255),
  "score_a"       integer,
  "score_b"       integer,
  "status"        varchar(10) NOT NULL DEFAULT 'scheduled',
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "tournament_matches_tournament_foreign" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE,
  CONSTRAINT "tournament_matches_team_a_foreign" FOREIGN KEY ("team_a_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "tournament_matches_team_b_foreign" FOREIGN KEY ("team_b_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "tournament_matches_status_check" CHECK ("status" IN ('scheduled', 'finished'))
);
CREATE INDEX IF NOT EXISTS "tournament_matches_tournament_index" ON "tournament_matches" ("tournament_id", "scheduled_at");
