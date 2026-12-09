import type { Metadata } from "next";
import { brandFont } from "@/config/fonts";

export const metadata: Metadata = {
  title: { default: "Quản trị", template: "%s · Quản trị datgio.vn" },
  robots: { index: false, follow: false },
};

/** Khu admin dùng chung font và màu thương hiệu với website khách và khu đối tác. */
export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className={`${brandFont.variable} flex min-h-dvh flex-col bg-background font-brand`}>
      {children}
    </div>
  );
}
