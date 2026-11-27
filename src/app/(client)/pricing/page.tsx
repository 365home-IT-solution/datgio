import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { PriceTableView } from "@/features/court/components/price-table-view";
import { getPublicPricing } from "@/services/backend/catalog";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/bang-gia/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.pricing, {
    title: "Bảng giá thuê sân",
    description:
      "Bảng giá thuê sân thể thao theo khung giờ và ngày trong tuần của các sân trên hệ thống: bóng đá, cầu lông, tennis, pickleball.",
  });
}

/** Bảng giá của mọi sân đang hiển thị, theo khung giờ và thứ trong tuần. */
export default function PricingPage() {
  return (
    <PageFrame
      trail={[{ name: "Bảng giá", path: routes.pricing }]}
      title="Bảng giá thuê sân"
      description="Giá theo khung giờ và ngày trong tuần, đơn vị đồng. Giá thực tế có thể thay đổi theo ngày lễ hoặc chương trình khuyến mãi."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <PricingList />
      </Suspense>
    </PageFrame>
  );
}

async function PricingList() {
  await connection();
  const courts = await getPublicPricing();
  if (courts.length === 0) {
    return <p className="mt-8 text-muted-foreground">Chưa có bảng giá. Vui lòng quay lại sau.</p>;
  }
  return (
    <div className="mt-8 flex flex-col gap-12">
      {courts.map((court) => (
        <section key={court.id} aria-labelledby={`court-${court.id}`}>
          <h2 id={`court-${court.id}`} className="text-xl font-semibold">
            <Link href={routes.court(court.slug)} className="hover:underline">
              {court.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sân {court.category.name}
            {court.provinceName ? ` · ${court.provinceName}` : ""}
          </p>
          {court.priceTable && (
            <div className="mt-4">
              <PriceTableView table={court.priceTable} />
            </div>
          )}
          {court.units.map((unit) => (
            <div key={unit.id} className="mt-6">
              <h3 className="mb-2 font-medium">{unit.name}</h3>
              <PriceTableView table={unit.priceTable!} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
