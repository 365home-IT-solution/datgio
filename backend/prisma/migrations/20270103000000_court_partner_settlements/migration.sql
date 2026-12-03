-- Đối soát hoa hồng theo tháng giữa nền tảng và đối tác (như PartnerSettlement của 365sport). Bảng `partner_settlements` cũ
-- của schema v3 dùng cách tính khác (theo kỳ, PayOS) nên không tái dùng.
CREATE TABLE IF NOT EXISTS "court_partner_settlements" (
  "id"                 bigserial PRIMARY KEY,
  "partner_id"         uuid NOT NULL,
  "month"              varchar(7) NOT NULL,
  "order_count"        integer NOT NULL DEFAULT 0,
  "gross_revenue"      bigint NOT NULL DEFAULT 0,
  "refunds"            bigint NOT NULL DEFAULT 0,
  "net_revenue"        bigint NOT NULL DEFAULT 0,
  "commission_rate"    numeric(5,2) NOT NULL DEFAULT 0,
  "commission_amount"  bigint NOT NULL DEFAULT 0,
  "adjustment_amount"  bigint NOT NULL DEFAULT 0,
  "adjustment_note"    varchar(500),
  "amount_due"         bigint NOT NULL DEFAULT 0,
  "status"             varchar(10) NOT NULL DEFAULT 'pending',
  "paid_at"            timestamptz(6),
  "payment_method"     varchar(15),
  "payment_reference"  varchar(100),
  "created_by"         varchar(40),
  "created_at"         timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"         timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_partner_settlements_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_partner_settlements_partner_month_key" ON "court_partner_settlements" ("partner_id", "month");
CREATE INDEX IF NOT EXISTS "court_partner_settlements_month_index" ON "court_partner_settlements" ("month", "status");
