"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { PartnerLoginStep } from "@/features/partner/components/partner-login-step";

/** Trang đăng nhập đối tác: đăng nhập xong vào trang tài khoản (gói dịch vụ, đối soát, nhận tiền) */
export function PartnerSignIn() {
  const router = useRouter();
  return (
    <div className="px-4 py-6">
      <Link
        href={routes.home}
        aria-label={`${siteConfig.name} — trang chủ`}
        className="inline-block"
      >
        <Image
          src="/logo.webp"
          alt={siteConfig.name}
          width={784}
          height={90}
          className="h-5 w-auto"
        />
      </Link>
      <PartnerLoginStep onSuccess={() => router.push(routes.partnerAccount)} />
      <p className="text-center text-sm">
        <Link href={routes.partner} className="underline underline-offset-4">
          Chưa là đối tác? Đăng ký tại đây
        </Link>
      </p>
    </div>
  );
}
