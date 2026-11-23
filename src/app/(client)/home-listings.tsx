import { LOCATIONS } from "@/constants/locations";
import { routes } from "@/constants/routes";
import { ListingRow } from "@/features/search/components/listing-row";
import { getListings } from "@/features/search/listings";
import { DEFAULT_CRITERIA } from "@/features/search/search-params";

/** Trang chủ: mỗi khu vực có chỗ ở một hàng thẻ trượt ngang. Không có chỗ ở nào thì không hiện gì. */
export function HomeListings({ className }: { className?: string }) {
  const rows = LOCATIONS.map((location) => ({
    location,
    ...getListings({ ...DEFAULT_CRITERIA, locationSlug: location.slug }),
  })).filter((row) => row.listings.length > 0);

  if (rows.length === 0) return null;

  return (
    <div className={className}>
      {rows.map(({ location, listings, isSample }) => (
        <ListingRow
          key={location.slug}
          title={`Còn phòng tại ${location.name}`}
          href={routes.search(location.slug)}
          listings={listings}
          note={isSample ? "Dữ liệu mẫu (chỉ khi chạy dev): tên và giá là hư cấu." : undefined}
        />
      ))}
    </div>
  );
}
