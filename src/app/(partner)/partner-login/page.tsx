import type { Metadata } from "next";
import { PartnerSignIn } from "@/features/partner/components/partner-sign-in";

export const metadata: Metadata = {
  title: "Đăng nhập đối tác",
  robots: { index: false, follow: true },
};

/** Đăng nhập khu đối tác (chủ sân). */
export default function PartnerLoginPage() {
  return <PartnerSignIn />;
}
