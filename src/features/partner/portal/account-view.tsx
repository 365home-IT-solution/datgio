"use client";

import { Button } from "@/components/ui/button";
import { partnerLabel, signOutAccount, usePartnerAccount } from "@/features/auth/use-account";
import { PaymentSection } from "@/features/partner/dashboard/payment-section";
import { PayosSection } from "@/features/partner/dashboard/payos-section";
import { SettlementsSection } from "@/features/partner/dashboard/settlements-section";
import { SubscriptionSection } from "@/features/partner/dashboard/subscription-section";

/** Tài khoản đối tác: đăng nhập, gói dịch vụ, tài khoản nhận tiền, PayOS và đối soát */
export function PartnerAccountView() {
  const { partner } = usePartnerAccount();
  return (
    <div className="flex w-full max-w-2xl flex-col gap-10">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
        <span className="min-w-0 truncate text-lg tabular-nums">
          {partner ? partnerLabel(partner) : ""}
        </span>
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          onClick={() => void signOutAccount()}
        >
          Đăng xuất
        </Button>
      </section>
      <SubscriptionSection />
      <PaymentSection />
      <PayosSection />
      <SettlementsSection />
    </div>
  );
}
