-- Khách doanh nghiệp như 365sport (CorporateAccount): một công ty được cấp hạn mức giờ sân mỗi kỳ, nhiều nhân viên
-- (là khách thường) cùng dùng hạn mức; đơn đặt bằng hạn mức được xác nhận ngay, công ty trả một lần mỗi kỳ.
CREATE TABLE IF NOT EXISTS "court_corporate_accounts" (
  "id"                       bigserial PRIMARY KEY,
  "partner_id"               uuid,
  "company_name"             varchar(255) NOT NULL,
  "tax_code"                 varchar(50),
  "contact_name"             varchar(255) NOT NULL,
  "contact_phone"            varchar(20) NOT NULL,
  "contact_email"            varchar(255),
  "billing_address"          text,
  "monthly_hour_quota"       numeric(8,2) NOT NULL,
  "hours_used_current_cycle" numeric(8,2) NOT NULL DEFAULT 0,
  "cycle_start_date"         date NOT NULL,
  "status"                   varchar(20) NOT NULL DEFAULT 'active',
  "notes"                    text,
  "created_at"               timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"               timestamptz(6) NOT NULL DEFAULT now(),
  "deleted_at"               timestamptz(6),
  CONSTRAINT "court_corporate_accounts_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id")
);
CREATE INDEX IF NOT EXISTS "court_corporate_accounts_partner_index" ON "court_corporate_accounts"("partner_id");

-- Gỡ nhân viên chỉ đặt removed_at, không xoá dòng để giữ lịch sử ai từng dùng hạn mức
CREATE TABLE IF NOT EXISTS "court_corporate_employees" (
  "id"          bigserial PRIMARY KEY,
  "account_id"  bigint NOT NULL,
  "customer_id" uuid NOT NULL,
  "added_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "removed_at"  timestamptz(6),
  CONSTRAINT "court_corporate_employees_account_foreign" FOREIGN KEY ("account_id") REFERENCES "court_corporate_accounts"("id") ON DELETE CASCADE,
  CONSTRAINT "court_corporate_employees_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
);
CREATE INDEX IF NOT EXISTS "court_corporate_employees_account_index" ON "court_corporate_employees"("account_id");
CREATE INDEX IF NOT EXISTS "court_corporate_employees_customer_index" ON "court_corporate_employees"("customer_id");

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "corporate_account_id" bigint;
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "corporate_hours" numeric(8,2);
CREATE INDEX IF NOT EXISTS "court_bookings_corporate_index" ON "court_bookings"("corporate_account_id");
