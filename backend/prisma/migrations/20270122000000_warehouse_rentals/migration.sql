-- Dịch vụ thuê dụng cụ gắn với vật tư trong kho và nhật ký mượn, trả (như WarehouseItemRental của 365sport)
ALTER TABLE "court_services" ADD COLUMN "warehouse_item_id" BIGINT REFERENCES "warehouse_items"("id") ON DELETE SET NULL;

CREATE TABLE "warehouse_item_rentals" (
  "id" BIGSERIAL PRIMARY KEY,
  "booking_extra_id" BIGINT NOT NULL REFERENCES "court_booking_extras"("id") ON DELETE CASCADE,
  "warehouse_item_id" BIGINT NOT NULL REFERENCES "warehouse_items"("id") ON DELETE CASCADE,
  "quantity" DECIMAL(15,2) NOT NULL,
  "rented_at" TIMESTAMPTZ(6) NOT NULL,
  "returned_at" TIMESTAMPTZ(6),
  "status" VARCHAR(20) NOT NULL DEFAULT 'rented',
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6),
  "updated_at" TIMESTAMPTZ(6),
  CONSTRAINT "warehouse_item_rentals_status_check" CHECK ("status" IN ('rented', 'returned', 'lost'))
);
CREATE INDEX "warehouse_item_rentals_status_idx" ON "warehouse_item_rentals"("status");
CREATE INDEX "warehouse_item_rentals_extra_idx" ON "warehouse_item_rentals"("booking_extra_id");
CREATE INDEX "warehouse_item_rentals_item_idx" ON "warehouse_item_rentals"("warehouse_item_id");
