import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { getSiteConfig } from "@/services/backend/site-config";

const DATE = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/**
 * Khối đầu trang chủ như thanh trên và banner của 365sport: ngày hôm nay, tên thương hiệu (logo, tên lấy từ Cài đặt >
 * Thương hiệu) kèm lời mời và nút Đặt sân ngay.
 */
export async function HomeBrandBanner({ className }: { className?: string }) {
  await connection();
  const config = await getSiteConfig();
  const brand = config.BRAND_NAME || siteConfig.name;
  const today = DATE.format(new Date());
  const label = today.charAt(0).toUpperCase() + today.slice(1);

  return (
    <section aria-label={brand} className={className}>
      <p className="mb-3 text-sm font-medium text-primary">{label}</p>
      <div className="relative flex flex-col gap-5 overflow-hidden rounded-3xl border bg-linear-to-r from-card via-card to-primary/10 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="flex items-center gap-4">
          {config.BRAND_LOGO && (
            <span className="relative size-14 shrink-0 overflow-hidden rounded-full border bg-card sm:size-16">
              <Image
                src={config.BRAND_LOGO}
                alt=""
                fill
                unoptimized
                sizes="64px"
                className="object-contain p-1.5"
              />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">Ưu đãi mới</p>
            <p className="text-xl font-bold sm:text-3xl">{brand}</p>
            <p className="text-sm text-muted-foreground sm:text-base">
              Đặt sân thể thao nhanh chóng, ưu đãi mỗi ngày
            </p>
          </div>
        </div>
        <Link
          href={routes.sports}
          className={cn(
            "inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground",
            "transition-colors hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
          )}
        >
          Đặt sân ngay
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}
