"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/** Bản đồ vị trí chỗ ở, chỉ nạp trên trình duyệt (Leaflet cần `window`). */
export const DraftLocationMap = dynamic(
  () => import("@/features/partner/components/draft-location-map").then((m) => m.DraftLocationMap),
  { ssr: false, loading: () => <Skeleton className="size-full rounded-3xl" /> },
);

/** Khung bản đồ chung của các bước vị trí. */
export const MAP_BOX = "relative h-[min(52dvh,30rem)] min-h-72 w-full";
