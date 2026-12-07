-- Gói dịch vụ đối tác: số chi nhánh tối đa và tính năng được dùng (như PartnerPlan của 365sport).
-- Gói đang có mặc định được dùng mọi tính năng, không giới hạn chi nhánh để không khoá đối tác hiện tại.
ALTER TABLE "subscription_plans" ADD COLUMN "max_branches" INTEGER;
ALTER TABLE "subscription_plans" ADD COLUMN "features" JSONB NOT NULL DEFAULT '[]';
UPDATE "subscription_plans" SET "features" = '["courts","bookings","price_boards","coupons","promotions","packages","warehouse","camera","staff_accounts","staff_permissions","staff_roles","audit_logs","reports","corporate","sepay_auto_confirm"]'::jsonb;
