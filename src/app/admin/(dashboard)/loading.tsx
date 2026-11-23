import { Skeleton } from "@/components/ui/skeleton";

/**
 * Suspense boundary của từng trang admin. Cần thiết cho điều hướng tức thì (instant navigation):
 * khi chuyển trang, layout được giữ nguyên nên Suspense trong layout không bao trang mới.
 */
export default function AdminLoading() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
      <div className="grid grid-cols-1 gap-4 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-92 rounded-2xl" />
    </>
  );
}
