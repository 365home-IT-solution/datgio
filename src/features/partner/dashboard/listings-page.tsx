"use client";

import { House, LayoutGrid, Rows3, SquarePen } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/constants/routes";
import { BulkEditDialog } from "@/features/partner/dashboard/bulk-edit-dialog";
import { EmptyState } from "@/features/partner/dashboard/empty-state";
import { ListingStatusBadge } from "@/features/partner/dashboard/listing-status-badge";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import { NewListingDialog } from "@/features/partner/dashboard/new-listing-dialog";
import { PLACE_TYPES, PROPERTY_TYPES } from "@/features/partner/listing-draft";
import { LISTING_STATUSES, type Listing } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { APPEAR, FADE } from "@/features/partner/motion";
import { cn } from "@/lib/utils";

type View = "list" | "grid";

const kindOf = (listing: Listing) =>
  [
    PROPERTY_TYPES.find((type) => type.id === listing.propertyType)?.label,
    PLACE_TYPES.find((type) => type.id === listing.placeType)?.label,
  ]
    .filter(Boolean)
    .join(" · ");

const placeOf = (listing: Listing) =>
  [listing.address.ward, listing.address.province].filter(Boolean).join(", ");

const titleOf = (listing: Listing) => listing.title.trim() || "Chưa có tiêu đề";

/**
 * Bài đăng của bạn. Ba nút: đổi kiểu xem (danh sách ⇄ lưới), tạo bài đăng, chọn nhiều bài để chỉnh sửa
 * hàng loạt. Danh sách trên điện thoại nhóm theo trạng thái; máy tính là bảng. Bấm vào bài để mở trình
 * chỉnh sửa (khi đang chọn nhiều thì bấm để tick).
 */
export function ListingsPage() {
  const listings = usePartnerStore((state) => state.listings);
  const [view, setView] = useState<View>("list");
  // null = không ở chế độ chọn nhiều
  const [picked, setPicked] = useState<string[] | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const selecting = picked !== null;
  const chosen = listings.filter((listing) => picked?.includes(listing.id));

  const togglePick = (id: string) =>
    setPicked((current) =>
      current?.includes(id) ? current.filter((item) => item !== id) : [...(current ?? []), id],
    );
  const pickBox = (listing: Listing) => (
    <Checkbox
      checked={picked?.includes(listing.id) ?? false}
      onCheckedChange={() => togglePick(listing.id)}
      aria-label={`Chọn ${titleOf(listing)}`}
      className="size-6 shrink-0 rounded-md [&_svg]:size-4"
    />
  );
  const OtherIcon = view === "list" ? LayoutGrid : Rows3;

  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-12 xl:px-20">
      <div className="flex items-start justify-between gap-3">
        <h1 className="max-w-40 text-2xl font-semibold tracking-tight sm:max-w-none sm:text-3xl">
          Bài đăng của bạn
        </h1>
        <div className="flex items-center gap-2">
          {listings.length > 0 && !selecting && (
            <Button
              type="button"
              variant="secondary"
              size="icon-lg"
              className="rounded-full"
              aria-label={view === "list" ? "Xem dạng lưới" : "Xem dạng danh sách"}
              onClick={() => setView(view === "list" ? "grid" : "list")}
            >
              <OtherIcon />
            </Button>
          )}
          <NewListingDialog />
          {listings.length > 0 && (
            <Button
              type="button"
              variant={selecting ? "default" : "secondary"}
              size="icon-lg"
              className="rounded-full"
              aria-label="Chọn nhiều bài đăng để chỉnh sửa"
              aria-pressed={selecting}
              onClick={() => {
                setPicked(selecting ? null : []);
                setView("list");
              }}
            >
              <SquarePen />
            </Button>
          )}
        </div>
      </div>

      {listings.length === 0 ? (
        <EmptyState
          icon={House}
          title="Bạn chưa có bài đăng nào"
          description="Đăng chỗ ở theo từng bước đơn giản, sau đó datgio.vn liên hệ ký hợp đồng."
        >
          <Button asChild size="lg" className="rounded-full">
            <Link href={routes.partner}>Tạo bài đăng mới</Link>
          </Button>
        </EmptyState>
      ) : view === "grid" ? (
        <ul
          className={cn("grid gap-8 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4", APPEAR)}
        >
          {listings.map((listing) => (
            <li key={listing.id}>
              <Link href={routes.partnerListing(listing.id)} className="group flex flex-col gap-3">
                <span className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
                  {listing.photos[0] ? (
                    <Image
                      src={listing.photos[0].url}
                      alt=""
                      fill
                      unoptimized
                      className="object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <House
                      aria-hidden
                      className="absolute inset-0 m-auto size-12 text-muted-foreground"
                    />
                  )}
                  <ListingStatusBadge
                    status={listing.status}
                    className="absolute top-3 left-3 shadow-sm"
                  />
                </span>
                <span className="flex flex-col">
                  <span className="font-medium group-hover:underline">{titleOf(listing)}</span>
                  <span className="text-sm text-muted-foreground">
                    {kindOf(listing)} tại {placeOf(listing)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {/* Máy tính: bảng */}
          <Table className={cn("hidden md:table", FADE)}>
            <TableHeader>
              <TableRow>
                <TableHead>Mục cho thuê</TableHead>
                <TableHead>Loại</TableHead>
                <TableHead>Vị trí</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {listings.map((listing) => (
                <TableRow
                  key={listing.id}
                  className="relative"
                  data-state={picked?.includes(listing.id) ? "selected" : undefined}
                >
                  <TableCell className="py-3">
                    {selecting ? (
                      <label className="flex cursor-pointer items-center gap-4 font-medium">
                        {pickBox(listing)}
                        <ListingThumb listing={listing} />
                        {titleOf(listing)}
                      </label>
                    ) : (
                      <Link
                        href={routes.partnerListing(listing.id)}
                        className="flex items-center gap-4 font-medium after:absolute after:inset-0 hover:underline"
                      >
                        <ListingThumb listing={listing} />
                        {titleOf(listing)}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{kindOf(listing)}</TableCell>
                  <TableCell className="text-muted-foreground">{placeOf(listing)}</TableCell>
                  <TableCell>
                    <ListingStatusBadge status={listing.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Điện thoại: nhóm theo trạng thái */}
          <div className={cn("flex flex-col gap-6 md:hidden", APPEAR)}>
            {LISTING_STATUSES.map((status) => {
              const group = listings.filter((listing) => listing.status === status.id);
              if (group.length === 0) return null;
              return (
                <section key={status.id} className="flex flex-col gap-2">
                  <h2 className="text-lg font-semibold">{status.label}</h2>
                  <ul className="flex flex-col gap-1">
                    {group.map((listing) => {
                      const body = (
                        <>
                          <ListingThumb listing={listing} className="size-16" />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="font-medium">{titleOf(listing)}</span>
                            <span className="text-sm text-muted-foreground">
                              {kindOf(listing)} tại {placeOf(listing)}
                            </span>
                          </span>
                        </>
                      );
                      return (
                        <li key={listing.id}>
                          {selecting ? (
                            <label
                              className={cn(
                                "flex cursor-pointer items-center gap-3 rounded-xl p-2",
                                picked.includes(listing.id) && "bg-muted",
                              )}
                            >
                              {pickBox(listing)}
                              {body}
                            </label>
                          ) : (
                            <Link
                              href={routes.partnerListing(listing.id)}
                              className="flex items-center gap-4 rounded-xl py-2"
                            >
                              {body}
                            </Link>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      {selecting && (
        <div
          role="region"
          aria-label="Chỉnh sửa nhiều bài đăng"
          data-floating-bar
          className="fixed inset-x-0 bottom-16 z-40 flex items-center justify-between gap-3 border-t bg-background px-4 py-3 shadow-[0_-4px_16px_color-mix(in_oklab,var(--foreground)_8%,transparent)] md:bottom-0 md:px-12"
        >
          <Button
            type="button"
            variant="ghost"
            className="h-12 px-4"
            onClick={() => setPicked(null)}
          >
            Hủy
          </Button>
          <Button
            type="button"
            className="h-12 rounded-xl px-6 text-base"
            disabled={chosen.length === 0}
            onClick={() => setBulkOpen(true)}
          >
            Chỉnh sửa {chosen.length} bài đăng
          </Button>
        </div>
      )}
      <BulkEditDialog listings={chosen} open={bulkOpen} onOpenChange={setBulkOpen} />
    </div>
  );
}
