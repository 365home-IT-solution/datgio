import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getAllCourts } from "@/features/court/all-courts";
import { CourtMapView } from "@/features/court/components/court-map-view";
import { getArea } from "@/services/backend/catalog";
import { getSiteConfig } from "@/services/backend/site-config";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Kết quả phụ thuộc bộ lọc trên URL → không cho index (tránh vô số URL trùng nội dung) */
export async function generateMetadata({
  params,
}: PageProps<"/s/[[...location]]">): Promise<Metadata> {
  const { location } = await params;
  const area = location?.[0] ? await getArea(location[0]).catch(() => null) : null;
  return {
    title: `Tìm kiếm sân${area ? ` tại ${area.name}` : ""}`,
    description:
      "Tìm kiếm sân thể thao theo giờ chất lượng, xem giá theo khung giờ và đặt lịch online.",
    robots: { index: false, follow: true },
  };
}

async function Content({
  params,
  searchParams,
}: Pick<PageProps<"/s/[[...location]]">, "params" | "searchParams">) {
  await connection();
  const [{ location }, query] = await Promise.all([params, searchParams]);
  const segments = location ?? [];
  // Chỉ nhận /s/ và /s/<khu-vực>/ (tỉnh/thành hoặc phường/xã có sân), như `/s/{location?}` của 365sport
  if (segments.length > 1) notFound();
  const slug = segments[0] ?? "";
  const [all, config, area] = await Promise.all([
    getAllCourts(),
    getSiteConfig(),
    slug ? getArea(slug) : Promise.resolve(null),
  ]);
  if (slug && !area) notFound();

  const inArea = area ? new Set(area.courts.map((court) => court.id)) : null;
  const type = one(query.type);
  const courts = all.courts.filter(
    (court) => (!inArea || inArea.has(court.id)) && (!type || court.categorySlug === type),
  );
  // Có khoá CARTO (Cài đặt > Bản đồ) thì dùng nền Voyager như 365sport, không thì nền Esri
  return (
    <CourtMapView
      courts={courts}
      tileKey={config.CARTO_BASEMAPS_KEY || null}
      initialSearch={one(query.q)?.slice(0, 100) ?? ""}
    />
  );
}

/**
 * Trang tìm kiếm sân `/s/{khu vực?}` (như `searchProduct` của 365sport): danh sách sân bên trái, bản đồ bên phải, lọc theo
 * khu vực trên đường dẫn và `?type=` (môn), `?q=` (từ khoá). `?view=branches` giống mặc định vì sân của datgio chính là chi nhánh.
 */
export default function SearchPage(props: PageProps<"/s/[[...location]]">) {
  return (
    <Suspense fallback={<div aria-hidden className="h-[60dvh]" />}>
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
