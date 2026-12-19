import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { CourtCard } from "@/features/court/components/court-card";
import { PageFrame } from "@/features/court/components/page-frame";
import { getArea, getAreas } from "@/services/backend/catalog";
import { readOrDefer } from "@/services/backend/defer-to-request";

const PLACEHOLDER = "__placeholder__";

/** Prerender các khu vực có sân lúc build (không có backend thì chỉ có placeholder, trả 404 khi vào). */
export async function generateStaticParams() {
  const areas = await getAreas();
  return areas.length > 0 ? areas.map((area) => ({ slug: area.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/areas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (slug === PLACEHOLDER) return { title: "Không tìm thấy khu vực", robots: { index: false } };
  const area = await getArea(slug).catch(() => null);
  if (!area) return { title: "Không tìm thấy khu vực", robots: { index: false } };
  const description = `Danh sách ${area.courtCount} sân thể thao tại ${area.name}: xem giá theo khung giờ và đặt lịch online.`;
  return {
    title: `Sân thể thao tại ${area.name}`,
    description,
    alternates: { canonical: routes.area(slug) },
    openGraph: { title: `Sân thể thao tại ${area.name}`, description, type: "website" },
  };
}

export default function AreaPage(props: PageProps<"/areas/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[1440px] px-4" aria-hidden />}>
      <AreaView params={props.params} />
    </Suspense>
  );
}

async function AreaView({ params }: Pick<PageProps<"/areas/[slug]">, "params">) {
  const { slug } = await params;
  const area = await readOrDefer(slug, () => getArea(slug));
  if (!area) notFound();

  return (
    <PageFrame
      trail={[
        { name: "Khu vực", path: routes.areas },
        { name: area.name, path: routes.area(slug) },
      ]}
      title={`Sân thể thao tại ${area.name}`}
      description={
        area.provinceName ? `${area.name}, ${area.provinceName}.` : "Các sân đang mở đặt lịch."
      }
    >
      <h2 className="mt-10 text-xl font-semibold">Sân tại {area.name}</h2>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {area.courts.map((court) => (
          <li key={court.id}>
            <CourtCard court={court} />
          </li>
        ))}
      </ul>
    </PageFrame>
  );
}
