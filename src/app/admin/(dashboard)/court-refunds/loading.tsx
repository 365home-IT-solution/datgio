import { Skeleton } from "@/components/ui/skeleton";

/** Suspense boundary cho /admin/court-refunds/ để chuyển trang tức thì trong layout admin */
export default function CourtRefundsLoading() {
  return (
    <>
      <Skeleton className="h-28 w-full rounded-3xl" />
      <Skeleton className="h-96 w-full rounded-3xl" />
    </>
  );
}
