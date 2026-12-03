import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { absoluteUrl } from "@/config/site";
import type { MyReferral } from "@/services/backend/account";

const reward = (type: MyReferral["couponType"], value: number) =>
  type === "percentage"
    ? `giảm ${value}%`
    : `giảm ${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/**
 * Giới thiệu bạn bè (như `GET /auth/referral` của 365sport): mã và link của khách, số bạn đã giới thiệu. Bạn đăng ký kèm mã
 * nhận ưu đãi ngay; người giới thiệu nhận thưởng sau đơn đầu tiên đã thanh toán của bạn. Ẩn khi chương trình đang tắt.
 */
export function ReferralCard({ referral }: { referral: MyReferral }) {
  if (!referral.enabled || !referral.code) return null;
  const link = absoluteUrl(`${routes.login}?ref=${referral.code}`);
  return (
    <div className="mt-5 border-t pt-4">
      <h3 className="font-semibold">Giới thiệu bạn bè</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Bạn của bạn nhập mã khi đăng ký sẽ được {reward(referral.couponType, referral.refereeValue)}
        . Khi bạn đó đặt sân và thanh toán xong đơn đầu tiên, bạn nhận mã{" "}
        {reward(referral.couponType, referral.referrerValue)} (dùng trong {referral.validityDays}{" "}
        ngày).
      </p>
      <p className="mt-3 flex items-center gap-2 text-lg font-semibold tracking-widest">
        {referral.code}
        <CopyButton value={referral.code} label="mã giới thiệu" />
      </p>
      <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{link}</span>
        <CopyButton value={link} label="link giới thiệu" />
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Đã giới thiệu {referral.referredCount} bạn, {referral.rewardedCount} bạn đã đặt đơn đầu
        tiên.
      </p>
    </div>
  );
}
