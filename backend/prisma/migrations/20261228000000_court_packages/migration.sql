-- Gói nhiều buổi (như `package_plans` và `customer_packages` của 365sport): gói bán sẵn do admin tạo cho một chi nhánh (hoặc một
-- số sân chơi của chi nhánh), khách mua thì giữ bản chụp phạm vi, số buổi và hạn tại lúc mua.
CREATE TABLE IF NOT EXISTS "court_package_plans" (
  "id"            bigserial PRIMARY KEY,
  "partner_id"    uuid,
  "court_id"      bigint NOT NULL,
  "unit_ids"      jsonb,
  "name"          varchar(255) NOT NULL,
  "sessions_count" integer NOT NULL,
  "price"         bigint NOT NULL,
  "validity_days" integer,
  "is_active"     boolean NOT NULL DEFAULT true,
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_package_plans_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_package_plans_sessions_check" CHECK ("sessions_count" > 0),
  CONSTRAINT "court_package_plans_price_check" CHECK ("price" >= 0)
);

CREATE TABLE IF NOT EXISTS "court_customer_packages" (
  "id"                 bigserial PRIMARY KEY,
  "plan_id"            bigint,
  "partner_id"         uuid,
  "customer_id"        uuid,
  "buyer_phone"        varchar(20) NOT NULL,
  "buyer_name"         varchar(255) NOT NULL,
  "court_id"           bigint NOT NULL,
  "unit_ids"           jsonb,
  "name"               varchar(255) NOT NULL,
  "sessions_total"     integer NOT NULL,
  "sessions_remaining" integer NOT NULL,
  "price_paid"         bigint NOT NULL DEFAULT 0,
  "purchased_at"       timestamptz(6) NOT NULL DEFAULT now(),
  "expires_at"         timestamptz(6),
  "sale_channel"       varchar(10) NOT NULL DEFAULT 'admin',
  "created_by"         uuid,
  CONSTRAINT "court_customer_packages_plan_foreign" FOREIGN KEY ("plan_id") REFERENCES "court_package_plans" ("id") ON DELETE SET NULL,
  CONSTRAINT "court_customer_packages_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE SET NULL,
  CONSTRAINT "court_customer_packages_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_customer_packages_remaining_check" CHECK ("sessions_remaining" >= 0 AND "sessions_remaining" <= "sessions_total")
);
CREATE INDEX IF NOT EXISTS "court_customer_packages_phone_index" ON "court_customer_packages" ("buyer_phone", "expires_at");
CREATE INDEX IF NOT EXISTS "court_customer_packages_customer_index" ON "court_customer_packages" ("customer_id");
