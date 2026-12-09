-- Quỹ nhóm góp tiền đặt sân như BookingFund, BookingFundMember, BookingFundContribution, BookingFundMessage của 365sport.
-- Trưởng nhóm tạo quỹ với mục tiêu và số tài khoản CÁ NHÂN của mình, thành viên chuyển khoản trực tiếp theo mã VietQR.
-- TIỀN KHÔNG ĐI QUA HỆ THỐNG: bảng chỉ theo dõi và minh bạch việc góp quỹ, không gắn với đơn đặt sân thật và không giữ
-- chỗ khung giờ (sân, ngày, giờ chỉ là thông tin mô tả). Số tiền đã góp của quỹ tính động bằng tổng các khoản đã xác nhận.
CREATE TABLE IF NOT EXISTS "booking_funds" (
  "id"                  bigserial PRIMARY KEY,
  "leader_customer_id"  uuid NOT NULL,
  "team_id"             bigint,
  "invite_code"         varchar(8) NOT NULL,
  "title"               varchar(150) NOT NULL,
  "note"                varchar(1000),
  "target_amount"       integer NOT NULL,
  "court_id"            bigint,
  "unit_id"             bigint,
  "slot_date"           date,
  "slot_start_minute"   smallint,
  "slot_end_minute"     smallint,
  "bank_bin"            varchar(10) NOT NULL,
  "bank_account_number" varchar(50) NOT NULL,
  "bank_account_holder" varchar(150) NOT NULL,
  "status"              varchar(12) NOT NULL DEFAULT 'collecting',
  "closed_at"           timestamptz(6),
  "created_at"          timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"          timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "booking_funds_leader_foreign" FOREIGN KEY ("leader_customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_funds_team_foreign" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL,
  CONSTRAINT "booking_funds_code_unique" UNIQUE ("invite_code"),
  CONSTRAINT "booking_funds_status_check" CHECK ("status" IN ('collecting', 'closed')),
  CONSTRAINT "booking_funds_target_check" CHECK ("target_amount" >= 1000)
);
CREATE INDEX IF NOT EXISTS "booking_funds_leader_index" ON "booking_funds" ("leader_customer_id");

-- Trưởng nhóm không có dòng ở đây (thành viên ngầm định). Chỉ thành viên approved mới được góp tiền và chat.
CREATE TABLE IF NOT EXISTS "booking_fund_members" (
  "id"           bigserial PRIMARY KEY,
  "fund_id"      bigint NOT NULL,
  "customer_id"  uuid NOT NULL,
  "status"       varchar(10) NOT NULL DEFAULT 'pending',
  "requested_at" timestamptz(6),
  "decided_at"   timestamptz(6),
  "created_at"   timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"   timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "booking_fund_members_fund_foreign" FOREIGN KEY ("fund_id") REFERENCES "booking_funds"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_fund_members_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_fund_members_unique" UNIQUE ("fund_id", "customer_id"),
  CONSTRAINT "booking_fund_members_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected'))
);
CREATE INDEX IF NOT EXISTS "booking_fund_members_customer_index" ON "booking_fund_members" ("customer_id", "status");

-- Từng lượt chuyển khoản kèm ảnh biên lai (tệp riêng tư), trưởng nhóm tự xác nhận hoặc từ chối.
CREATE TABLE IF NOT EXISTS "booking_fund_contributions" (
  "id"            bigserial PRIMARY KEY,
  "fund_id"       bigint NOT NULL,
  "customer_id"   uuid NOT NULL,
  "amount"        integer NOT NULL,
  "receipt_photo" varchar(300) NOT NULL,
  "status"        varchar(10) NOT NULL DEFAULT 'pending',
  "confirmed_at"  timestamptz(6),
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "booking_fund_contributions_fund_foreign" FOREIGN KEY ("fund_id") REFERENCES "booking_funds"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_fund_contributions_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_fund_contributions_status_check" CHECK ("status" IN ('pending', 'confirmed', 'rejected')),
  CONSTRAINT "booking_fund_contributions_amount_check" CHECK ("amount" >= 1000)
);
CREATE INDEX IF NOT EXISTS "booking_fund_contributions_fund_index" ON "booking_fund_contributions" ("fund_id", "status");

CREATE TABLE IF NOT EXISTS "booking_fund_messages" (
  "id"          bigserial PRIMARY KEY,
  "fund_id"     bigint NOT NULL,
  "customer_id" uuid NOT NULL,
  "body"        text NOT NULL,
  "created_at"  timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "booking_fund_messages_fund_foreign" FOREIGN KEY ("fund_id") REFERENCES "booking_funds"("id") ON DELETE CASCADE,
  CONSTRAINT "booking_fund_messages_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "booking_fund_messages_fund_index" ON "booking_fund_messages" ("fund_id", "id");
