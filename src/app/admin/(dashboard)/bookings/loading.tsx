import { Skeleton } from "@/components/ui/skeleton";

/** Suspense boundary cho /admin/bookings/ để chuyển trang tức thì trong layout admin */
export default function BookingsLoading() {
  return (
    <>
      <Skeleton className="h-28 w-full rounded-3xl" />
      <Skeleton className="h-96 w-full rounded-3xl" />
    </>
  );
}
