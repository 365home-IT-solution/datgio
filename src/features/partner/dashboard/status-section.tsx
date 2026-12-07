"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CHOICE_CARD } from "@/features/partner/components/step-heading";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import {
  LISTING_STATUSES,
  type Listing,
  type ListingStatus,
} from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/**
 * Trạng thái bài đăng. "Đang hoạt động" chỉ có sau khi 365home duyệt và ký hợp đồng, nên đối tác
 * chỉ tự chuyển được: đang hoạt động ⇄ đã hủy đăng, hoặc hủy một bài đang chờ duyệt.
 */
export function StatusSection({ listing }: { listing: Listing }) {
  const updateListing = usePartnerStore((state) => state.updateListing);
  // Bài chưa từng được duyệt: hủy đăng rồi đăng lại thì quay về chờ duyệt
  const approved = listing.approvedAt !== null;
  const allowed = (id: ListingStatus) =>
    id === listing.status ||
    id === "unlisted" ||
    (listing.status === "unlisted" && (approved ? id === "listed" : id === "pending"));

  return (
    <EditorSection title="Trạng thái bài đăng">
      <ToggleGroup
        type="single"
        spacing={3}
        value={listing.status}
        onValueChange={(value) =>
          value && updateListing(listing.id, { status: value as ListingStatus })
        }
        aria-label="Trạng thái bài đăng"
        className="grid w-full grid-cols-1 items-stretch"
      >
        {LISTING_STATUSES.map((status) => (
          <ToggleGroupItem
            key={status.id}
            value={status.id}
            disabled={!allowed(status.id)}
            className={CHOICE_CARD}
          >
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-medium">
                {status.id === "pending" && listing.status === "unlisted"
                  ? "Gửi duyệt lại"
                  : status.label}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {status.description}
              </span>
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {listing.status === "pending" && (
        <p className="rounded-2xl bg-muted p-4 text-sm">
          Bài đăng chuyển sang &quot;Đang hoạt động&quot; sau khi datgio.vn xác minh chỗ ở và hai
          bên ký hợp đồng (xem tab Hợp đồng & giấy tờ).
        </p>
      )}
    </EditorSection>
  );
}
