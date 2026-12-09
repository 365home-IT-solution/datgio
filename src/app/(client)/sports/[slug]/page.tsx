import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { CourtCard } from "@/features/court/components/court-card";
import { PageFrame } from "@/features/court/components/page-frame";
import { getSportCategories, getSportCategory } from "@/services/backend/catalog";

const PLACEHOLDER = "__placeholder__";

/** Prerender các danh mục đang bật lúc build (không có backend thì chỉ có placeholder, trả 404 khi vào). */
export async function generateStaticParams() {
  const categories = await getSportCategories();
  return categories.length > 0
    ? categories.map((category) => ({ slug: category.slug }))
    : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/sports/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // Placeholder của generateStaticParams (build không có backend): không gọi backend
  if (slug === PLACEHOLDER) return { title: "Không tìm thấy danh mục", robots: { index: false } };
  const category = await getSportCategory(slug).catch(() => null);
  if (!category) return { title: "Không tìm thấy danh mục", robots: { index: false } };
  const description =
    category.description ??
    `Đặt sân ${category.name} online nhanh chóng: xem sân, giá theo khung giờ và đặt lịch trên ${siteConfig.name}.`;
  return {
    title: `Đặt sân ${category.name} - Đặt lịch online`,
    description,
    alternates: { canonical: routes.sportCategory(slug) },
    openGraph: {
      title: `Đặt sân ${category.name}`,
      description,
      type: "website",
      ...(category.imageUrl && { images: [category.imageUrl] }),
    },
  };
}

export default function SportCategoryPage(props: PageProps<"/sports/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <CategoryView params={props.params} />
    </Suspense>
  );
}

async function CategoryView({ params }: Pick<PageProps<"/sports/[slug]">, "params">) {
  // Đọc lúc có request: build trên CI không có backend nên không prerender được dữ liệu danh mục
  await connection();
  const { slug } = await params;
  const category = await getSportCategory(slug);
  if (!category) notFound();

  return (
    <PageFrame
      trail={[
        { name: "Sân thể thao", path: routes.sports },
        { name: `Sân ${category.name}`, path: routes.sportCategory(slug) },
      ]}
      title={`Đặt sân ${category.name}`}
      description={category.description}
      extraSchema={[
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `Sân ${category.name}`,
          numberOfItems: category.courts.length,
          itemListElement: category.courts.map((court, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: court.name,
          })),
        },
      ]}
    >
      <h2 className="mt-10 text-xl font-semibold">Danh sách sân {category.name}</h2>
      {category.courts.length === 0 ? (
        <p className="mt-4 text-muted-foreground">
          Chưa có sân {category.name} nào. Vui lòng quay lại sau.
        </p>
      ) : (
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {category.courts.map((court) => (
            <li key={court.id}>
              <CourtCard court={court} />
            </li>
          ))}
        </ul>
      )}
    </PageFrame>
  );
}
