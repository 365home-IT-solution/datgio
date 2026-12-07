"use client";

import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StepHeading } from "@/features/partner/components/step-heading";
import { SubscriptionSection } from "@/features/partner/dashboard/subscription-section";
import { SettlementsSection } from "@/features/partner/dashboard/settlements-section";
import { PaymentSection } from "@/features/partner/dashboard/payment-section";
import { PayosSection } from "@/features/partner/dashboard/payos-section";
import { BusinessProfileSections } from "@/features/partner/dashboard/business-profile-sections";
import { isProfileComplete } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { partnerLabel, signOutAccount, usePartnerAccount } from "@/features/auth/use-account";

/** Tài khoản đối tác: tài khoản đăng nhập, thông tin doanh nghiệp để ký hợp đồng, đăng xuất. */
export function AccountPage() {
  const { partner } = usePartnerAccount();
  const done = usePartnerStore((state) => isProfileComplete(state.profile));
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 py-6 sm:px-6 sm:py-10">
      <StepHeading title="Tài khoản" />
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Tài khoản đăng nhập</h2>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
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
        </div>
      </section>
      <SubscriptionSection />
      <PaymentSection />
      <PayosSection />
      <SettlementsSection />
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h2 id="business-info" className="text-2xl font-semibold tracking-tight">
            Thông tin doanh nghiệp
          </h2>
          <p className="text-muted-foreground">
            Cần thực hiện để datgio.vn ký hợp đồng và chi trả tiền đặt phòng cho bạn.
          </p>
        </div>
        {done && (
          <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm">
            <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
            Đã đủ thông tin doanh nghiệp. datgio.vn sẽ dùng để soạn hợp đồng.
          </p>
        )}
        <BusinessProfileSections />
      </section>
    </div>
  );
}
