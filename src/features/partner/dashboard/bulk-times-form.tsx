"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Listing } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";

/**
 * Sửa giờ cho nhiều bài đăng. `check`: giờ nhận – trả phòng, chỉ áp dụng cho bài cho thuê theo ngày.
 * `quiet`: giờ yên tĩnh trong nội quy, áp dụng cho mọi bài.
 */
export function BulkTimesForm({
  kind,
  listings,
  onSaved,
}: {
  kind: "check" | "quiet";
  listings: Listing[];
  onSaved: () => void;
}) {
  const updateListing = usePartnerStore((state) => state.updateListing);
  const updateGuide = usePartnerStore((state) => state.updateGuide);
  const targets =
    kind === "check" ? listings.filter((listing) => listing.pricingMode === "daily") : listings;
  const first = targets[0];
  const [from, setFrom] = useState(
    kind === "check"
      ? (first?.daily.checkIn ?? "14:00")
      : (first?.guide.rules.quietFrom ?? "22:00"),
  );
  const [to, setTo] = useState(
    kind === "check" ? (first?.daily.checkOut ?? "12:00") : (first?.guide.rules.quietTo ?? "07:00"),
  );

  if (targets.length === 0) {
    return (
      <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
        Các bài đã chọn đều cho thuê theo khung giờ nên không có giờ nhận – trả phòng. Giờ của từng
        khung chỉnh ở mục Mức giá của mỗi bài.
      </p>
    );
  }

  const save = () => {
    targets.forEach((listing) =>
      kind === "check"
        ? updateListing(listing.id, { daily: { ...listing.daily, checkIn: from, checkOut: to } })
        : updateGuide(listing.id, {
            rules: { ...listing.guide.rules, quietFrom: from, quietTo: to },
          }),
    );
    onSaved();
  };

  return (
    <div className="flex flex-col gap-5">
      {kind === "check" && targets.length < listings.length && (
        <p className="text-sm text-muted-foreground">
          Chỉ áp dụng cho {targets.length} bài cho thuê theo ngày trong số {listings.length} bài đã
          chọn.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-2">
          <span className="font-medium">{kind === "check" ? "Giờ nhận phòng" : "Yên tĩnh từ"}</span>
          <Input
            type="time"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="h-12 text-base md:text-base"
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-medium">{kind === "check" ? "Giờ trả phòng" : "Đến"}</span>
          <Input
            type="time"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="h-12 text-base md:text-base"
          />
        </label>
      </div>
      <Button
        type="button"
        className="h-12 rounded-xl text-base"
        disabled={from === "" || to === ""}
        onClick={save}
      >
        Lưu cho {targets.length} bài đăng
      </Button>
    </div>
  );
}
