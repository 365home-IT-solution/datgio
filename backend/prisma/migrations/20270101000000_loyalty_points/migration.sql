-- Điểm thưởng (như LoyaltyService của 365sport): số dư trên khách, sổ giao dịch điểm, và cột đánh dấu đơn đã được tính vào
-- tổng chi tiêu để cộng và trừ chi tiêu đúng một lần cho mỗi đơn.
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "loyalty_points" integer NOT NULL DEFAULT 0;
ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "spending_counted_at" timestamptz(6);

CREATE TABLE IF NOT EXISTS "loyalty_transactions" (
  "id"            bigserial PRIMARY KEY,
  "customer_id"   uuid NOT NULL,
  "booking_id"    bigint,
  "type"          varchar(10) NOT NULL,
  "points"        integer NOT NULL,
  "balance_after" integer NOT NULL,
  "coupon_code"   varchar(50),
  "note"          varchar(255),
  "created_by"    uuid,
  "created_at"    timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "loyalty_transactions_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "loyalty_transactions_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings"("id") ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS "loyalty_transactions_customer_id_id_idx" ON "loyalty_transactions" ("customer_id", "id");
CREATE INDEX IF NOT EXISTS "loyalty_transactions_booking_id_idx" ON "loyalty_transactions" ("booking_id");
