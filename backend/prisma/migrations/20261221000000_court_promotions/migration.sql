-- Khuyến mãi theo khung giờ, giảm khi đặt nhiều khung và đặt cả ngày (như `promotions`, `full_booking_discount`,
-- `bulk_discount_rules` của 365sport; sân chơi tương ứng với `room`)
CREATE TABLE IF NOT EXISTS "court_promotions" (
  "id"                      bigserial PRIMARY KEY,
  "partner_id"              uuid,
  "name"                    varchar(255) NOT NULL,
  "description"             text,
  "type"                    varchar(20) NOT NULL,
  "value"                   bigint NOT NULL,
  "label_client"            varchar(100),
  "start_at"                timestamptz(6) NOT NULL,
  "end_at"                  timestamptz(6) NOT NULL,
  "applicable_days_of_week" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "excluded_dates"          jsonb NOT NULL DEFAULT '[]'::jsonb,
  "applicable_time_slots"   jsonb NOT NULL DEFAULT '[]'::jsonb,
  "is_active"               boolean NOT NULL DEFAULT true,
  "created_by"              uuid,
  "created_at"              timestamptz(6),
  "updated_at"              timestamptz(6),
  CONSTRAINT "court_promotions_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_promotions_type_check" CHECK ("type" IN ('percentage', 'fixed', 'increase_percentage', 'increase_fixed')),
  CONSTRAINT "court_promotions_value_check" CHECK ("value" >= 0 AND ("type" NOT IN ('percentage', 'increase_percentage') OR "value" <= 100)),
  CONSTRAINT "court_promotions_range_check" CHECK ("end_at" > "start_at")
);

CREATE TABLE IF NOT EXISTS "court_promotion_slots" (
  "promotion_id" bigint NOT NULL,
  "unit_id"      bigint NOT NULL,
  "time_slot_id" bigint NOT NULL,
  PRIMARY KEY ("promotion_id", "unit_id", "time_slot_id"),
  CONSTRAINT "court_promotion_slots_promotion_foreign" FOREIGN KEY ("promotion_id") REFERENCES "court_promotions" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_promotion_slots_unit_foreign" FOREIGN KEY ("unit_id") REFERENCES "court_units" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_promotion_slots_slot_foreign" FOREIGN KEY ("time_slot_id") REFERENCES "court_time_slots" ("id") ON DELETE CASCADE
);

-- Giảm cả ngày ("10%" hoặc "50000") và giảm theo số khung giờ ([{ "slots": 3, "discount": 10 }]) của từng sân chơi
ALTER TABLE "court_units"
  ADD COLUMN IF NOT EXISTS "full_booking_discount" varchar(20),
  ADD COLUMN IF NOT EXISTS "bulk_discount_rules"   jsonb;

ALTER TABLE "court_bookings"
  ADD COLUMN IF NOT EXISTS "promotion_discount" bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "system_discount"    bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "discount_details"   jsonb;
