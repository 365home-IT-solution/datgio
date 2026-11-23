import { Skeleton } from "@/components/ui/skeleton";

/**
 * Suspense boundary cho /admin/branches/ và các trang con (thêm, sửa): điều hướng giữa các trang admin
 * giữ nguyên layout, nên mỗi segment cần loading riêng để chuyển trang tức thì.
 */
export default function BranchesLoading() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
      <Skeleton className="h-12 w-full max-w-xl rounded-full" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
