import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { JsonLd } from "@/components/seo/json-ld";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { absoluteUrl, siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { getSportCategories, getSportCategory, type PublicCourt } from "@/services/backend/catalog";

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

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

async function CategoryView({ params }: Pick<PageProps<"/sports/[slug]">, "params">) {
  // Đọc lúc có request: build trên CI không có backend nên không prerender được dữ liệu danh mục
  await connection();
  const { slug } = await params;
  const category = await getSportCategory(slug);
  if (!category) notFound();

  const breadcrumbs = [
    { name: "Trang chủ", path: routes.home },
    { name: `Sân ${category.name}`, path: routes.sportCategory(slug) },
  ];
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: absoluteUrl(item.path),
      })),
    },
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
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:py-12">
      <JsonLd data={schema} />
      <Breadcrumb aria-label="Đường dẫn">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={routes.home}>Trang chủ</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Sân {category.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">Đặt sân {category.name}</h1>
      {category.description && (
        <p className="mt-3 max-w-3xl whitespace-pre-line text-muted-foreground">
          {category.description}
        </p>
      )}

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
    </main>
  );
}

function CourtCard({ court }: { court: PublicCourt }) {
  const place = [court.address, court.wardName, court.provinceName].filter(Boolean).join(", ");
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border">
      <div className="relative aspect-[4/3] bg-muted">
        {court.coverUrl && (
          <Image
            src={court.coverUrl}
            alt={`Ảnh ${court.name}`}
            fill
            unoptimized
            sizes="(min-width: 1024px) 384px, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold">{court.name}</h3>
        {place && (
          <p className="flex gap-1.5 text-sm text-muted-foreground">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0" />
            {place}
          </p>
        )}
        {court.shortDescription && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{court.shortDescription}</p>
        )}
        <p className="mt-auto pt-2 text-sm">
          {court.unitCount} sân chơi
          {court.priceFrom !== null && (
            <>
              {" · "}
              <span className="font-semibold">Từ {money(court.priceFrom)}</span>
            </>
          )}
        </p>
      </div>
    </article>
  );
}
