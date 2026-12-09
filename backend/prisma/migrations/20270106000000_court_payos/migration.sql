-- PayOS như 365sport (PayOSCredentialResolver, PaymentSetupService): đối tác có thể dùng khoá PayOS riêng, không có thì dùng
-- khoá chung của nền tảng (biến môi trường). Khoá bí mật lưu đã mã hoá (AES-256-GCM), không lưu dạng chữ thường.
CREATE TABLE IF NOT EXISTS "court_payos_credentials" (
  "partner_id"       uuid PRIMARY KEY,
  "client_id"        varchar(255) NOT NULL,
  "api_key_enc"      text NOT NULL,
  "checksum_key_enc" text NOT NULL,
  "is_active"        boolean NOT NULL DEFAULT true,
  "created_at"       timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"       timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_payos_credentials_partner_foreign" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE CASCADE
);

-- Mỗi lần tạo link thanh toán ghi một dòng: mã đơn PayOS (orderCode) dùng để biết webhook thuộc đơn và đối tác nào
CREATE TABLE IF NOT EXISTS "court_payos_links" (
  "id"              bigserial PRIMARY KEY,
  "booking_id"      bigint NOT NULL,
  "partner_id"      uuid,
  "order_code"      bigint NOT NULL,
  "amount"          bigint NOT NULL,
  "payment_link_id" varchar(255),
  "checkout_url"    text,
  "qr_code"         text,
  "status"          varchar(10) NOT NULL DEFAULT 'pending',
  "expires_at"      timestamptz(6),
  "paid_at"         timestamptz(6),
  "created_at"      timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_payos_links_order_code_unique" UNIQUE ("order_code"),
  CONSTRAINT "court_payos_links_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "court_payos_links_booking_index" ON "court_payos_links" ("booking_id");
