-- Đánh giá và yêu thích sân thể thao (như RoomRating và Wishlist của 365sport). Hai bảng `room_ratings` và `wishlists` của
-- schema v3 gắn với chỗ ở (`rooms`) nên không tái dùng. Đánh giá gắn với chi nhánh (`courts`), một khách một đánh giá.
ALTER TABLE "courts" ADD COLUMN IF NOT EXISTS "rating_score" numeric(2,1);

CREATE TABLE IF NOT EXISTS "court_ratings" (
  "id"           bigserial PRIMARY KEY,
  "customer_id"  uuid NOT NULL,
  "court_id"     bigint NOT NULL,
  "booking_id"   bigint,
  "star"         smallint NOT NULL,
  "comment"      text,
  "is_hidden"    boolean NOT NULL DEFAULT false,
  "reply"        text,
  "replied_at"   timestamptz(6),
  "replied_by"   uuid,
  "created_at"   timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"   timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_ratings_star_check" CHECK ("star" BETWEEN 1 AND 5),
  CONSTRAINT "court_ratings_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "court_ratings_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE,
  CONSTRAINT "court_ratings_replied_by_foreign" FOREIGN KEY ("replied_by") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_ratings_customer_court_key" ON "court_ratings" ("customer_id", "court_id");
CREATE INDEX IF NOT EXISTS "court_ratings_court_index" ON "court_ratings" ("court_id", "is_hidden");

CREATE TABLE IF NOT EXISTS "court_wishlists" (
  "id"           bigserial PRIMARY KEY,
  "customer_id"  uuid NOT NULL,
  "court_id"     bigint NOT NULL,
  "created_at"   timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_wishlists_customer_foreign" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
  CONSTRAINT "court_wishlists_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "court_wishlists_customer_court_key" ON "court_wishlists" ("customer_id", "court_id");
CREATE INDEX IF NOT EXISTS "court_wishlists_court_index" ON "court_wishlists" ("court_id");
