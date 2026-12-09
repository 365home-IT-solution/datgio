-- Phạm vi dữ liệu của nhân viên (như UserBranchPermission và DataScope của 365sport)
CREATE TABLE "staff_court_access" (
  "user_id" UUID NOT NULL,
  "court_id" BIGINT NOT NULL,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "staff_court_access_pkey" PRIMARY KEY ("user_id", "court_id"),
  CONSTRAINT "staff_court_access_user_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "staff_court_access_court_fk" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE
);
CREATE INDEX "staff_court_access_court_idx" ON "staff_court_access"("court_id");

CREATE TABLE "staff_data_scopes" (
  "user_id" UUID NOT NULL,
  "only_own_bookings" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMPTZ(6),
  CONSTRAINT "staff_data_scopes_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "staff_data_scopes_user_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
