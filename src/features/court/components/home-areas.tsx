import Link from "next/link";
import { connection } from "next/server";
import { routes } from "@/constants/routes";
import { getAreas } from "@/services/backend/catalog";

/** Đặt sân theo khu vực: link tới trang từng tỉnh thành đang có sân (liên kết nội bộ cho SEO địa phương) */
export async function HomeAreas({ className }: { className?: string }) {
  await connection();
  const provinces = (await getAreas()).filter((area) => area.kind === "province");
  if (provinces.length === 0) return null;

  return (
    <section aria-labelledby="home-areas" className={className}>
      <h2 id="home-areas" className="text-xl font-semibold sm:text-2xl">
        Đặt sân theo khu vực
      </h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {provinces.map((area) => (
          <li key={area.slug}>
            <Link
              href={routes.area(area.slug)}
              className="flex flex-col rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="font-semibold">Đặt sân tại {area.name}</span>
              <span className="text-sm text-muted-foreground">{area.courtCount} sân đang mở</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
