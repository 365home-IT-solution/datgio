-- Huấn luyện viên (như Coach / order_coaches của 365sport): HLV thuộc một chi nhánh sân, khách thuê theo giờ khi đặt sân.
CREATE TABLE IF NOT EXISTS "court_coaches" (
  "id"               bigserial PRIMARY KEY,
  "court_id"         bigint NOT NULL,
  "partner_id"       uuid,
  "name"             varchar(255) NOT NULL,
  "slug"             varchar(255) NOT NULL,
  "phone"            varchar(20),
  "email"            varchar(255),
  "photo"            varchar(500),
  "specialties"      varchar(500),
  "certifications"   varchar(500),
  "bio"              text,
  "years_experience" integer NOT NULL DEFAULT 0,
  "hourly_rate"      bigint NOT NULL DEFAULT 0,
  "is_active"        boolean NOT NULL DEFAULT true,
  "created_at"       timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"       timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_coaches_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE,
  CONSTRAINT "court_coaches_slug_unique" UNIQUE ("slug")
);
CREATE INDEX IF NOT EXISTS "court_coaches_court_index" ON "court_coaches" ("court_id", "is_active");

-- HLV được thuê trong một đơn; giữ nguyên tên và giá lúc đặt. starts_at / ends_at dùng để chặn trùng giờ của HLV.
CREATE TABLE IF NOT EXISTS "court_booking_coaches" (
  "id"          bigserial PRIMARY KEY,
  "booking_id"  bigint NOT NULL,
  "coach_id"    bigint NOT NULL,
  "coach_name"  varchar(255) NOT NULL,
  "hourly_rate" bigint NOT NULL DEFAULT 0,
  "minutes"     integer NOT NULL,
  "subtotal"    bigint NOT NULL DEFAULT 0,
  "starts_at"   timestamptz(6) NOT NULL,
  "ends_at"     timestamptz(6) NOT NULL,
  "created_at"  timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_booking_coaches_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings"("id") ON DELETE CASCADE,
  CONSTRAINT "court_booking_coaches_coach_foreign" FOREIGN KEY ("coach_id") REFERENCES "court_coaches"("id") ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS "court_booking_coaches_booking_index" ON "court_booking_coaches" ("booking_id");
CREATE INDEX IF NOT EXISTS "court_booking_coaches_coach_index" ON "court_booking_coaches" ("coach_id", "starts_at", "ends_at");

-- Tiền thuê HLV nằm trong tổng đơn dưới dạng khoản phát sinh loại coach
ALTER TABLE "court_booking_extras" DROP CONSTRAINT IF EXISTS "court_booking_extras_kind_check";
ALTER TABLE "court_booking_extras" ADD CONSTRAINT "court_booking_extras_kind_check"
  CHECK ("kind" IN ('service', 'surcharge', 'discount', 'coach'));
