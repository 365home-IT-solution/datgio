"use client";

import { MapPin } from "lucide-react";
import { useListing } from "@/features/partner/listing-store";
import { formatAddress } from "@/features/partner/listing-draft";

/** Địa chỉ đang đăng, nổi trên đầu bản đồ. */
export function AddressChip() {
  const address = useListing((state) => state.address);
  return (
    <p className="pointer-events-none absolute top-3 right-14 left-3 z-[600] flex items-start gap-3 rounded-2xl bg-card px-4 py-3 text-sm shadow-lg sm:top-4 sm:right-16 sm:left-4 sm:rounded-full sm:text-base">
      <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 sm:size-5" />
      {formatAddress(address)}
    </p>
  );
}
