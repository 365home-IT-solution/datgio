import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { getAllCourts } from "@/features/court/all-courts";
import { CourtMapView } from "@/features/court/components/court-map-view";
import { getSiteConfig } from "@/services/backend/site-config";
import { getPageSections } from "@/services/backend/site-layout";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/ban-do/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.map, {
    title: "Bản đồ sân thể thao",
    description:
      "Tìm sân thể thao gần bạn trên bản đồ: xem giá, lọc theo môn và chỉ đường tới sân.",
  });
}

async function MapContent() {
  await connection();
  const [{ courts }, config, parts] = await Promise.all([
    getAllCourts(),
    getSiteConfig(),
    getPageSections("map"),
  ]);
  // Có khoá CARTO (Cài đặt > Bản đồ) thì dùng nền Voyager như 365sport, không thì nền Esri
  return <CourtMapView courts={courts} tileKey={config.CARTO_BASEMAPS_KEY || null} parts={parts} />;
}

/** Trang bản đồ sân. */
export default function MapPage() {
  return (
    <Suspense fallback={<div aria-hidden className="h-[60dvh]" />}>
      <MapContent />
    </Suspense>
  );
}
