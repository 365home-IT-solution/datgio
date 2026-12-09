-- Yêu cầu hoá đơn VAT cho đơn đặt sân (như `invoice_requests` của 365sport): mỗi đơn một yêu cầu; bị từ chối thì gửi lại
-- trên cùng dòng.
CREATE TABLE IF NOT EXISTS "court_invoice_requests" (
  "id"             bigserial PRIMARY KEY,
  "booking_id"     bigint NOT NULL,
  "customer_id"    uuid,
  "partner_id"     uuid,
  "company_name"   varchar(255) NOT NULL,
  "tax_code"       varchar(20) NOT NULL,
  "address"        varchar(500) NOT NULL,
  "email"          varchar(255) NOT NULL,
  "note"           varchar(500),
  "status"         varchar(10) NOT NULL DEFAULT 'pending',
  "invoice_number" varchar(50),
  "invoice_file"   varchar(500),
  "issued_at"      timestamptz(6),
  "reject_reason"  varchar(500),
  "handled_by"     uuid,
  "created_at"     timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"     timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_invoice_requests_booking_foreign" FOREIGN KEY ("booking_id") REFERENCES "court_bookings" ("id") ON DELETE CASCADE,
  CONSTRAINT "court_invoice_requests_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE SET NULL,
  CONSTRAINT "court_invoice_requests_status_check" CHECK ("status" IN ('pending', 'issued', 'rejected'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_invoice_requests_booking_unique" ON "court_invoice_requests" ("booking_id");
CREATE INDEX IF NOT EXISTS "court_invoice_requests_status_index" ON "court_invoice_requests" ("status", "created_at");
