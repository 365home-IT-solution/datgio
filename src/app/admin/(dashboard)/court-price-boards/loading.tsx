import { Skeleton } from "@/components/ui/skeleton";

/** Suspense boundary cho /admin/court-price-boards/ để chuyển trang tức thì trong layout admin */
export default function PriceBoardsLoading() {
  return (
    <>
      <Skeleton className="h-24 w-full rounded-3xl" />
      <Skeleton className="h-80 w-full rounded-3xl" />
    </>
  );
}
