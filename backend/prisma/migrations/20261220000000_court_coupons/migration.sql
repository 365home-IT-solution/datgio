-- Mã giảm giá cho đặt sân (như `coupons`, `coupon_room_time_slot`, `coupon_customers` của 365sport)
CREATE TABLE IF NOT EXISTS "court_coupons" (
  "id"              bigserial PRIMARY KEY,
  "partner_id"      uuid,
  "code"            varchar(50) NOT NULL,
  "name"            varchar(255) NOT NULL,
  "description"     varchar(500),
  "type"            varchar(10) NOT NULL,
  "value"           bigint NOT NULL,
  "apply_type"      varchar(15) NOT NULL DEFAULT 'all_courts',
  "court_id"        bigint,
  "min_order_value" bigint,
  "max_discount"    bigint,
  "usage_limit"     integer,
  "used_count"      integer NOT NULL DEFAULT 0,
  "start_at"        timestamptz(6),
  "end_at"          timestamptz(6),
  "is_active"       boolean NOT NULL DEFAULT true,
  "customer_id"     uuid,
  "created_by"      uuid,
  "created_at"      timestamptz(6),
  "updated_at"      timestamptz(6),
  CONSTRAINT "court_coupons_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_coupons_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_coupons_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE SET NULL,
  CONSTRAINT "court_coupons_type_check" CHECK ("type" IN ('percentage', 'fixed')),
  CONSTRAINT "court_coupons_apply_check" CHECK ("apply_type" IN ('all_courts', 'specific_court', 'specific_slot')),
  CONSTRAINT "court_coupons_value_check" CHECK ("value" >= 0 AND ("type" <> 'percentage' OR "value" <= 100))
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_coupons_code_unique" ON "court_coupons" ("code");

CREATE TABLE IF NOT EXISTS "court_coupon_slots" (
  "coupon_id"    bigint NOT NULL,
  "time_slot_id" bigint NOT NULL,
  PRIMARY KEY ("coupon_id", "time_slot_id"),
  CONSTRAINT "court_coupon_slots_coupon_foreign" FOREIGN KEY ("coupon_id") REFERENCES "court_coupons" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_coupon_slots_slot_foreign" FOREIGN KEY ("time_slot_id") REFERENCES "court_time_slots" ("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "court_coupon_customers" (
  "coupon_id"   bigint NOT NULL,
  "customer_id" uuid NOT NULL,
  "assigned_at" timestamptz(6),
  PRIMARY KEY ("coupon_id", "customer_id"),
  CONSTRAINT "court_coupon_customers_coupon_foreign" FOREIGN KEY ("coupon_id") REFERENCES "court_coupons" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_coupon_customers_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE CASCADE
);

ALTER TABLE "court_bookings"
  ADD COLUMN IF NOT EXISTS "coupon_codes"    jsonb,
  ADD COLUMN IF NOT EXISTS "coupon_discount" bigint NOT NULL DEFAULT 0;
