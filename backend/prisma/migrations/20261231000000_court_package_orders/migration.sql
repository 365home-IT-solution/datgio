-- Khách tự mua gói nhiều buổi bằng QR (như đơn `package_purchase` của 365sport): đơn mua gói chờ thanh toán, khi tiền về đúng
-- số tiền (webhook Pay2S) hoặc admin xác nhận thì gói được kích hoạt cho khách. Tiền chuyển khoản dùng mã đơn bắt đầu bằng G.
CREATE TABLE IF NOT EXISTS "court_package_orders" (
  "id"                   bigserial PRIMARY KEY,
  "code"                 varchar(20) NOT NULL,
  "plan_id"              bigint,
  "partner_id"           uuid,
  "court_id"             bigint NOT NULL,
  "customer_id"          uuid,
  "buyer_name"           varchar(255) NOT NULL,
  "buyer_phone"          varchar(20) NOT NULL,
  "name"                 varchar(255) NOT NULL,
  "sessions_count"       integer NOT NULL,
  "unit_ids"             jsonb,
  "validity_days"        integer,
  "amount"               bigint NOT NULL,
  "status"               varchar(10) NOT NULL DEFAULT 'pending',
  "expires_at"           timestamptz(6) NOT NULL,
  "paid_at"              timestamptz(6),
  "package_id"           bigint,
  "provider_ref"         varchar(100),
  "payment_proof"        varchar(100),
  "bank_transfer_status" varchar(10),
  "proof_uploaded_at"    timestamptz(6),
  "created_at"           timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"           timestamptz(6) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_package_orders_code_key" ON "court_package_orders" ("code");
CREATE UNIQUE INDEX IF NOT EXISTS "court_package_orders_provider_ref_key" ON "court_package_orders" ("provider_ref");
CREATE INDEX IF NOT EXISTS "court_package_orders_customer_index" ON "court_package_orders" ("customer_id", "status");
CREATE INDEX IF NOT EXISTS "court_package_orders_status_index" ON "court_package_orders" ("status", "created_at");
