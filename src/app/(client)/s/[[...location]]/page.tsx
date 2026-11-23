import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findLocation, LOCATIONS } from "@/constants/locations";
import { SearchHydrator } from "@/features/search/components/search-hydrator";
import { SearchResults as ResultList } from "@/features/search/components/search-results";
import { getListings } from "@/features/search/listings";
import { locationLabel, parseSearchCriteria } from "@/features/search/search-params";

/** Trang kết quả phụ thuộc bộ lọc trên URL → không cho index (tránh vô số URL trùng nội dung). */
export const metadata: Metadata = {
  title: "Tìm chỗ ở",
  robots: { index: false, follow: true },
};

/** Prerender khung trang cho "mọi khu vực" và từng khu vực đã biết. */
export function generateStaticParams() {
  return [{ location: [] }, ...LOCATIONS.map((location) => ({ location: [location.slug] }))];
}

export default function SearchPage(props: PageProps<"/s/[[...location]]">) {
  return (
    // data-compact-header: header chung dùng kiểu thu gọn (biến thể compact-page: trong globals.css)
    <section data-compact-header className="px-4 sm:px-6 lg:px-12 lg:pb-12">
      <Suspense fallback={<div className="h-40 animate-pulse rounded-3xl bg-muted" />}>
        <SearchResults params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}

async function SearchResults({
  params,
  searchParams,
}: Pick<PageProps<"/s/[[...location]]">, "params" | "searchParams">) {
  const [{ location }, rawQuery] = await Promise.all([params, searchParams]);
  const segments = location ?? [];
  const slug = segments[0] ?? "";
  // Chỉ nhận /s/ và /s/<khu-vực-đã-biết>/
  if (segments.length > 1 || (slug && !findLocation(slug))) notFound();

  // Tham số lặp lại (?a=1&a=2) → lấy giá trị đầu
  const query = Object.fromEntries(
    Object.entries(rawQuery).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  const criteria = parseSearchCriteria(slug, query);
  const place = locationLabel(criteria);
  const title = place ? `tại ${place}` : "ở mọi khu vực";
  const { listings, isSample } = getListings(criteria);

  return (
    <>
      <SearchHydrator locationSlug={slug} query={query} />
      {listings.length > 0 ? (
        // Đổi khu vực, hình thức hay loại phòng → làm mới bộ lọc (khoảng giá phụ thuộc hình thức)
        <ResultList
          key={`${slug}-${criteria.mode}-${criteria.roomType}`}
          listings={listings}
          mode={criteria.mode}
          title={title}
          note={
            isSample ? "Dữ liệu mẫu (chỉ khi chạy dev): tên và giá chỗ ở là hư cấu." : undefined
          }
        />
      ) : (
        <div className="mt-8 rounded-3xl border border-dashed p-10 text-center">
          <h1 className="text-lg font-medium">Chưa có dữ liệu chỗ ở {title}</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Trang này đã nhận đúng tiêu chí trên thanh tìm kiếm. Danh sách chỗ ở sẽ hiển thị khi
            website được nối với dữ liệu đặt phòng.
          </p>
        </div>
      )}
    </>
  );
}
