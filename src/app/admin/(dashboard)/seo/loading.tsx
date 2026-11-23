import { Skeleton } from "@/components/ui/skeleton";

/**
 * Suspense boundary riêng cho /admin/seo/. Điều hướng client từ trang khác trong admin giữ nguyên
 * layout `(dashboard)`, nên `(dashboard)/loading.tsx` không bao segment này — thiếu file này thì
 * `requireAdmin()` (đọc cookie) chặn điều hướng tức thì.
 */
export default function SeoLoading() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-9 w-80 rounded-full" />
        <Skeleton className="h-9 w-56 rounded-full" />
      </div>
      <Skeleton className="h-120 rounded-2xl" />
    </>
  );
}
