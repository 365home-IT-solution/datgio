import { Skeleton } from "@/components/ui/skeleton";

/** Suspense boundary cho /admin/court-series/ để chuyển trang tức thì trong layout admin */
export default function CourtSeriesLoading() {
  return (
    <>
      <Skeleton className="h-24 w-full rounded-3xl" />
      <Skeleton className="h-96 w-full rounded-3xl" />
    </>
  );
}
