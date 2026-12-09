import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { getAccount } from "@/features/auth/session";
import { PartnerAccountView } from "@/features/partner/portal/account-view";
import { PortalPage } from "@/features/partner/portal/portal-page";

export const metadata: Metadata = { title: "Tài khoản" };

async function Account() {
  const account = await getAccount();
  if (account?.kind !== "partner") redirect(routes.partnerLogin);
  return (
    <PortalPage title="Tài khoản" description="Gói dịch vụ, tài khoản nhận tiền và đối soát.">
      <PartnerAccountView />
    </PortalPage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Account />
    </Suspense>
  );
}
