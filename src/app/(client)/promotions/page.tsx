import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { getPublicPromotions, type PublicPromotion } from "@/services/backend/catalog";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/khuyen-mai/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.promotions, {
    title: "Khuyến mãi đặt sân",
    description:
      "Mã giảm giá và ưu đãi đang chạy khi đặt sân thể thao online: nhập mã lúc thanh toán để được giảm.",
  });
}

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const date = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));

const discount = (item: PublicPromotion) =>
  item.type === "percentage" ? `Giảm ${item.value}%` : `Giảm ${money(item.value)}`;

/** Mã khuyến mãi công khai đang chạy. */
export default function PromotionsPage() {
  return (
    <PageFrame
      trail={[{ name: "Khuyến mãi", path: routes.promotions }]}
      title="Khuyến mãi"
      description="Các mã giảm giá đang chạy. Nhập mã ở bước thanh toán để được giảm."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <PromotionList />
      </Suspense>
    </PageFrame>
  );
}

async function PromotionList() {
  await connection();
  const items = await getPublicPromotions();
  if (items.length === 0) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Hiện chưa có chương trình khuyến mãi nào.</p>
        <Button asChild variant="outline" className="mt-4 rounded-xl">
          <Link href={routes.sports}>Xem sân thể thao</Link>
        </Button>
      </div>
    );
  }
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-2 rounded-2xl border p-5">
          <p className="text-sm font-medium text-primary">{discount(item)}</p>
          <h2 className="text-lg font-semibold">{item.name}</h2>
          {item.description && (
            <p className="line-clamp-3 text-sm text-muted-foreground">{item.description}</p>
          )}
          <dl className="mt-1 space-y-1 text-sm text-muted-foreground">
            <div>Áp dụng: {item.courtName ?? "mọi sân"}</div>
            {item.minOrderValue !== null && <div>Đơn từ {money(item.minOrderValue)}</div>}
            {item.maxDiscount !== null && item.type === "percentage" && (
              <div>Giảm tối đa {money(item.maxDiscount)}</div>
            )}
            <div>
              {date(item.startAt)}
              {item.endAt ? ` - ${date(item.endAt)}` : " - không giới hạn"}
            </div>
          </dl>
          <p className="mt-auto pt-3 text-sm">
            Mã:{" "}
            <span className="rounded-lg bg-muted px-2 py-1 font-mono font-semibold">
              {item.code}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}
