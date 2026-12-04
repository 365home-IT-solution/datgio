-- "Tìm bạn chơi" như OpenMatch của 365sport: khách đã đặt sân mở đơn của mình cho khách khác xin ghép cùng chơi.
-- Mỗi đơn chỉ mở một kèo; khách khác vào ngay, không cần chủ kèo duyệt. Khách rời kèo thì giữ dòng với trạng thái "left".

-- Trình độ của khách (beginner, intermediate, advanced, pro), dùng để hiện cho chủ kèo và lọc kèo
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "skill_level" varchar(20);

CREATE TABLE IF NOT EXISTS "court_open_matches" (
  "id"                  bigserial PRIMARY KEY,
  "booking_id"          bigint NOT NULL,
  "host_customer_id"    uuid NOT NULL,
  "court_id"            bigint NOT NULL,
  "unit_id"             bigint,
  "play_date"           date NOT NULL,
  "start_minute"        smallint NOT NULL,
  "end_minute"          smallint NOT NULL,
  "players_needed"      smallint NOT NULL,
  "players_joined"      smallint NOT NULL DEFAULT 0,
  "min_skill_level"     varchar(20),
  "max_skill_level"     varchar(20),
  "price_per_player"    bigint,
  "note"                text,
  "status"              varchar(10) NOT NULL DEFAULT 'open',
  "bank_bin"            varchar(10),
  "bank_account_number" varchar(50),
  "bank_account_holder" varchar(150),
  "created_at"          timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"          timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_open_matches_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings"("id") ON DELETE CASCADE,
  CONSTRAINT "court_open_matches_host_foreign" FOREIGN KEY ("host_customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "court_open_matches_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE,
  CONSTRAINT "court_open_matches_booking_unique" UNIQUE ("booking_id")
);
CREATE INDEX IF NOT EXISTS "court_open_matches_browse_index"
  ON "court_open_matches" ("status", "court_id", "unit_id", "play_date");

CREATE TABLE IF NOT EXISTS "court_open_match_participants" (
  "id"            bigserial PRIMARY KEY,
  "open_match_id" bigint NOT NULL,
  "customer_id"   uuid NOT NULL,
  "status"        varchar(10) NOT NULL DEFAULT 'joined',
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_open_match_participants_match_foreign" FOREIGN KEY ("open_match_id") REFERENCES "court_open_matches"("id") ON DELETE CASCADE,
  CONSTRAINT "court_open_match_participants_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "court_open_match_participants_unique" UNIQUE ("open_match_id", "customer_id")
);
