-- Vắng mặt theo luồng 365sport (Order::markNoShow): đơn đã thanh toán mà khách không đến chỉ được ghi nhãn `no_show_at`,
-- KHÔNG đổi `status` (đơn vẫn giữ chỗ tới hết giờ, không hoàn tiền) và cộng `customers.no_show_count`.

ALTER TABLE "court_bookings" ADD COLUMN IF NOT EXISTS "no_show_at" timestamptz(6);
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "no_show_count" integer NOT NULL DEFAULT 0;

-- Đơn đã đánh dấu vắng mặt theo cách cũ (status = no_show): chuyển về xác nhận kèm nhãn, tính lại số lần của khách
UPDATE "court_bookings"
  SET "no_show_at" = COALESCE("updated_at", now()), "status" = 'confirmed'
  WHERE "status" = 'no_show';

UPDATE "customers" c
  SET "no_show_count" = n.total
  FROM (
    SELECT "customer_id", count(*)::int AS total
    FROM "court_bookings"
    WHERE "no_show_at" IS NOT NULL AND "customer_id" IS NOT NULL
    GROUP BY "customer_id"
  ) n
  WHERE c."id" = n."customer_id";

COMMENT ON COLUMN "court_bookings"."no_show_at" IS 'Lúc nhân viên đánh dấu khách vắng mặt; status giữ nguyên confirmed';
COMMENT ON COLUMN "customers"."no_show_count" IS 'Số lần khách bị đánh dấu vắng mặt (chỉ hiển thị tham khảo)';
