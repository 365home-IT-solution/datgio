import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { formatMoney } from "@/features/admin/format";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { PageFrame } from "@/features/court/components/page-frame";
import { accountApi, type MyCoupon } from "@/services/backend/account";

export const metadata: Metadata = {
  title: "Mã giảm giá của tôi",
  robots: { index: false, follow: false },
};

const SCOPE: Record<string, string> = {
  all: "Mọi sân",
  court: "Một sân cụ thể",
  slot: "Khung giờ cụ thể",
};

const STATE: Record<string, { label: string; usable: boolean }> = {
  usable: { label: "Dùng được", usable: true },
  upcoming: { label: "Chưa đến ngày dùng", usable: false },
  expired: { label: "Đã hết hạn", usable: false },
  disabled: { label: "Đã tắt", usable: false },
  exhausted: { label: "Hết lượt dùng", usable: false },
};

const discount = (c: MyCoupon) =>
  c.type === "percentage" ? `Giảm ${c.value}%` : `Giảm ${formatMoney(c.value)}`;

function expiry(iso: string | null) {
  if (!iso) return "Không giới hạn thời gian";
  const date = new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  return `Hết hạn ${date}`;
}

async function Coupons() {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Đăng nhập để xem mã giảm giá của bạn.</p>
        <Button asChild className="mt-4 rounded-xl">
          <Link href={routes.login}>Đăng nhập</Link>
        </Button>
      </div>
    );
  }
  const data = await accountApi.allCoupons(token).catch(() => null);
  if (!data) {
    return (
      <p className="mt-8 text-muted-foreground">Không tải được mã giảm giá. Vui lòng thử lại.</p>
    );
  }
  if (data.items.length === 0) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Bạn chưa có mã giảm giá nào.</p>
        <Button asChild variant="outline" className="mt-4 rounded-xl">
          <Link href={routes.promotions}>Xem khuyến mãi</Link>
        </Button>
      </div>
    );
  }
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2">
      {data.items.map((coupon) => {
        const state = STATE[coupon.state ?? "usable"] ?? STATE.usable;
        return (
          <li
            key={coupon.id}
            className={`flex flex-col gap-3 rounded-2xl border p-5 ${state.usable ? "" : "opacity-70"}`}
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <p className="text-lg font-semibold">{discount(coupon)}</p>
                <span
                  className={`shrink-0 rounded-full border px-3 py-0.5 text-xs font-medium ${state.usable ? "border-primary text-primary" : "text-muted-foreground"}`}
                >
                  {state.label}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{coupon.name}</p>
            </div>
            {coupon.description && <p className="text-sm">{coupon.description}</p>}
            <ul className="space-y-0.5 text-sm text-muted-foreground">
              <li>{SCOPE[coupon.applyType] ?? "Mọi sân"}</li>
              {coupon.minOrderValue ? <li>Đơn từ {formatMoney(coupon.minOrderValue)}</li> : null}
              {coupon.type === "percentage" && coupon.maxDiscount ? (
                <li>Giảm tối đa {formatMoney(coupon.maxDiscount)}</li>
              ) : null}
              {coupon.usageRemaining !== null && <li>Còn {coupon.usageRemaining} lượt dùng</li>}
              <li>{expiry(coupon.endAt)}</li>
            </ul>
            <div className="mt-auto flex items-center justify-between gap-3 rounded-xl bg-muted px-4 py-2">
              <span className="font-mono text-sm font-semibold tracking-wide">{coupon.code}</span>
              {state.usable && <CopyButton value={coupon.code} label="mã giảm giá" />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Mã giảm giá của khách (như màn Ví mã giảm giá của 365sport). */
export default function AccountCouponsPage() {
  return (
    <PageFrame
      trail={[
        { name: "Tài khoản", path: routes.account },
        { name: "Mã giảm giá", path: routes.accountCoupons },
      ]}
      title="Mã giảm giá của tôi"
      description="Các mã bạn có, kèm trạng thái. Nhập mã còn dùng được ở bước đặt sân để được giảm giá."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Coupons />
      </Suspense>
    </PageFrame>
  );
}
