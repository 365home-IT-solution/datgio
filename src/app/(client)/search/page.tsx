import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { CourtCard } from "@/features/court/components/court-card";
import { PageFrame } from "@/features/court/components/page-frame";
import { searchCourts } from "@/features/court/search-courts";

/** Kết quả phụ thuộc từ khoá trên URL nên không cho index. */
export const metadata: Metadata = {
  title: "Tìm sân",
  robots: { index: false, follow: true },
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Results({ searchParams }: Pick<PageProps<"/search">, "searchParams">) {
  const q = (one((await searchParams).q) ?? "").trim().slice(0, 60);
  if (!q) {
    return (
      <p className="mt-8 text-muted-foreground">
        Nhập tên sân, địa chỉ hoặc khu vực vào ô tìm kiếm ở đầu trang.
      </p>
    );
  }
  const hits = await searchCourts(q, 60);
  if (hits.length === 0) {
    return (
      <p className="mt-8 text-muted-foreground">
        Không thấy sân nào khớp &ldquo;{q}&rdquo;. Thử từ khoá ngắn hơn hoặc xem bản đồ sân.
      </p>
    );
  }
  return (
    <>
      <p className="mt-6 text-sm text-muted-foreground">
        {hits.length} sân khớp &ldquo;{q}&rdquo;
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {hits.map((hit) => (
          <li key={hit.id}>
            <CourtCard court={{ ...hit, latitude: null, longitude: null }} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** Kết quả tìm sân theo tên, địa chỉ, khu vực (không cần gõ dấu). */
export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <PageFrame
      trail={[{ name: "Tìm sân", path: routes.courtSearch() }]}
      title="Tìm sân"
      description="Tìm theo tên sân, địa chỉ hoặc khu vực."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}
