-- Mã giảm giá có sẵn gắn thêm cho hạng thành viên (như bảng `membership_tier_coupon` của 365sport): khách giữ hạng nào thì được
-- phát các mã gắn với hạng đó (ghi vào `court_coupon_customers`). Gỡ mã khỏi hạng không thu hồi mã đã phát.
CREATE TABLE IF NOT EXISTS "court_membership_tier_coupons" (
  "tier_id"    bigint NOT NULL,
  "coupon_id"  bigint NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("tier_id", "coupon_id"),
  CONSTRAINT "court_tier_coupons_tier_foreign" FOREIGN KEY ("tier_id") REFERENCES "membership_tiers"("id") ON DELETE CASCADE,
  CONSTRAINT "court_tier_coupons_coupon_foreign" FOREIGN KEY ("coupon_id") REFERENCES "court_coupons"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "court_tier_coupons_coupon_index" ON "court_membership_tier_coupons" ("coupon_id");
