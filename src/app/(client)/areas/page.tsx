import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { getAreas } from "@/services/backend/catalog";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/khu-vuc/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.areas, {
    title: "Sân thể thao theo khu vực",
    description:
      "Tìm sân thể thao gần bạn theo tỉnh thành, quận huyện: xem sân, giá và đặt lịch online.",
  });
}

/** SEO local: danh sách tỉnh/thành và phường/xã có sân, mỗi khu vực mở trang riêng `/khu-vuc/<slug>/`. */
export default function AreasPage() {
  return (
    <PageFrame
      trail={[{ name: "Khu vực", path: routes.areas }]}
      title="Sân thể thao theo khu vực"
      description="Chọn khu vực để xem các sân gần bạn."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <AreaLists />
      </Suspense>
    </PageFrame>
  );
}

async function AreaLists() {
  await connection();
  const areas = await getAreas();
  if (areas.length === 0) {
    return <p className="mt-8 text-muted-foreground">Chưa có sân nào. Vui lòng quay lại sau.</p>;
  }
  const byKey: Record<SectionKey<"areas">, { title: string; items: typeof areas }> = {
    provinces: {
      title: "Tỉnh, thành phố",
      items: areas.filter((area) => area.kind === "province"),
    },
    wards: { title: "Phường, xã", items: areas.filter((area) => area.kind === "ward") },
  };
  const sections = await getPageSections("areas");
  const groups = sections.map((key) => byKey[key]).filter((group) => group.items.length > 0);
  return (
    <div className="mt-8 flex flex-col gap-10">
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="text-xl font-semibold">{group.title}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {group.items.map((area) => (
              <li key={`${area.kind}-${area.slug}`}>
                <Link
                  href={routes.area(area.slug)}
                  className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors hover:bg-muted"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{area.name}</span>
                    {area.provinceName && (
                      <span className="block truncate text-sm text-muted-foreground">
                        {area.provinceName}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {area.courtCount} sân
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
