import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

/**
 * Trang đăng nhập admin, cùng kiểu thẻ đăng nhập của website (`/dang-nhap/`, theo cửa sổ đăng nhập
 * Airbnb): header chỉ có logo, thẻ 480px bo 32px giữa trang; điện thoại thì thẻ tràn màn hình.
 */
export default function LoginPage() {
  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-4 sm:px-6 lg:h-20 lg:px-10">
          <Link prefetch={false} href={routes.home} aria-label="datgio.vn — trang chủ">
            <Image
              src="/logo.webp"
              alt="datgio.vn"
              width={784}
              height={90}
              priority
              className="h-5 w-auto lg:h-6"
            />
          </Link>
        </div>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center sm:items-center sm:p-10">
        <div className="w-full max-w-[480px] px-6 py-10 sm:rounded-[32px] sm:border sm:px-8 sm:shadow-[0_8px_24px_rgb(0_0_0/0.06)]">
          {/* useSearchParams (?from=) cần Suspense */}
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </>
  );
}
