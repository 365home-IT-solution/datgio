-- Giới thiệu bạn bè như 365sport: dùng lại bảng referral_codes, referrals, referral_settings của schema v3.
-- 365sport thưởng hai bên khác nhau (người được giới thiệu nhận ngay khi đăng ký, người giới thiệu nhận sau đơn đầu tiên đã
-- thanh toán của bạn), nên thêm giá trị thưởng riêng cho người giới thiệu; coupon_value là thưởng của người được giới thiệu.
ALTER TABLE "referral_settings" ADD COLUMN IF NOT EXISTS "referrer_coupon_value" numeric(12,2) NOT NULL DEFAULT 10;
