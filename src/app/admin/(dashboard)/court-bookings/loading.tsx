import { Skeleton } from "@/components/ui/skeleton";

/** Suspense boundary cho /admin/court-bookings/ để chuyển trang tức thì trong layout admin */
export default function CourtBookingsLoading() {
  return (
    <>
      <Skeleton className="h-28 w-full rounded-3xl" />
      <Skeleton className="h-96 w-full rounded-3xl" />
    </>
  );
}
