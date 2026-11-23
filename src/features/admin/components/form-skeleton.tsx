import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ cho trang thêm / sửa (tiêu đề + vài mục form) */
export function FormSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-64 rounded-lg" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="flex flex-col gap-5">
          <Skeleton className="h-7 w-48 rounded-lg" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-12 rounded-xl" />
          </div>
        </div>
      ))}
    </>
  );
}
