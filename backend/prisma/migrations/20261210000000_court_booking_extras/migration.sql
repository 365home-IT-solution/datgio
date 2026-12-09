-- Khoản phát sinh của đơn đặt sân (dịch vụ, phụ thu, giảm giá): cộng vào tổng tiền của đơn, thu bằng luồng thu tiền có sẵn.
-- `amount` có dấu (giảm giá là số âm). `court_bookings.extra_amount` là tổng các khoản chưa gỡ.

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "extra_amount" bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "court_booking_extras" (
  "id"         bigserial PRIMARY KEY,
  "booking_id" bigint NOT NULL,
  "kind"       varchar(10) NOT NULL,
  "service_id" bigint,
  "label"      varchar(255) NOT NULL,
  "quantity"   integer NOT NULL DEFAULT 1,
  "unit_price" bigint NOT NULL DEFAULT 0,
  "amount"     bigint NOT NULL DEFAULT 0,
  "note"       varchar(255),
  "created_by" uuid,
  "voided_at"  timestamptz(6),
  "created_at" timestamptz(6),
  CONSTRAINT "court_booking_extras_kind_check" CHECK ("kind" IN ('service', 'surcharge', 'discount')),
  CONSTRAINT "court_booking_extras_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "court_booking_extras_booking_id_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_booking_extras_service_id_foreign" FOREIGN KEY ("service_id") REFERENCES "court_services" ("id") ON DELETE SET NULL,
  CONSTRAINT "court_booking_extras_created_by_foreign" FOREIGN KEY ("created_by") REFERENCES "users" ("id")
);

CREATE INDEX IF NOT EXISTS "court_booking_extras_booking_id_index" ON "court_booking_extras" ("booking_id");

COMMENT ON COLUMN "court_bookings"."extra_amount" IS 'Tổng các khoản phát sinh chưa gỡ (đã nằm trong total_amount)';
