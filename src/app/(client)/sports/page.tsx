import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { getSportCategories } from "@/services/backend/catalog";
import { pageMetadata } from "@/services/wordpress/seo-pages";
import { canOptimizeImage } from "@/lib/image";

/** SEO: WordPress → "SEO trang" có đường dẫn "/san-the-thao/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.sports, {
    title: "Sân thể thao",
    description:
      "Đặt sân bóng đá, cầu lông, tennis, pickleball online: chọn môn, xem sân, giá theo khung giờ và đặt lịch nhanh.",
  });
}

/** Danh mục chính: mọi môn thể thao đang bật, mỗi môn mở trang danh sách sân của môn đó. */
export default function SportsPage() {
  return (
    <PageFrame
      trail={[{ name: "Sân thể thao", path: routes.sports }]}
      title="Sân thể thao"
      description="Chọn môn bạn muốn chơi để xem danh sách sân, giá và đặt lịch."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Categories />
      </Suspense>
    </PageFrame>
  );
}

async function Categories() {
  // Build trên CI không có backend: đọc lúc có request
  await connection();
  const categories = await getSportCategories();
  if (categories.length === 0) {
    return (
      <p className="mt-8 text-muted-foreground">Chưa có môn thể thao nào. Vui lòng quay lại sau.</p>
    );
  }
  return (
    <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            href={routes.sportCategory(category.slug)}
            className="flex h-full flex-col items-center gap-3 rounded-2xl border p-4 text-center transition-colors hover:bg-muted"
          >
            <span className="relative size-24">
              {category.imageUrl && (
                <Image
                  src={category.imageUrl}
                  alt=""
                  fill
                  unoptimized={!canOptimizeImage(category.imageUrl)}
                  sizes="96px"
                  className="object-contain"
                />
              )}
            </span>
            <span className="font-semibold">Sân {category.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
