"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/constants/routes";
import { AuthFlow } from "@/features/account/components/auth-flow";
import { signOutAccount, useCustomer } from "@/features/auth/use-account";
import { formatPhone } from "@/lib/phone";

const CARD =
  "mx-auto flex w-full max-w-[480px] flex-col overflow-hidden sm:rounded-[32px] sm:border";

/** Thẻ đăng nhập của trang `/dang-nhap/`; đã đăng nhập thì chào và mời tìm chỗ ở. */
export function LoginPanel() {
  const { ready, customer: user } = useCustomer();

  if (!ready) return <Skeleton className={`${CARD} h-[480px] border-0`} />;

  if (user) {
    return (
      <div className={`${CARD} sm:p-8`}>
        <h1 className="text-[22px] leading-tight font-semibold">
          {user.fullName ? `Xin chào, ${user.fullName}!` : "Xin chào!"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          Bạn đã đăng nhập bằng số {formatPhone(user.phone)}.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button asChild className="h-12 rounded-lg px-6 text-base font-semibold">
            <Link href={routes.bookingLookup}>Xem đơn đặt phòng</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void signOutAccount()}
            className="h-12 rounded-lg px-6 text-base font-semibold"
          >
            Đăng xuất
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={CARD}>
      <AuthFlow />
    </div>
  );
}
