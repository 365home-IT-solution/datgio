import { Skeleton } from "@/components/ui/skeleton";

/** Khung chờ của trang thư viện ảnh: thẻ trạng thái, khu tải ảnh, lưới ảnh */
export default function MediaLoading() {
  return (
    <>
      <Skeleton className="h-36 rounded-3xl" />
      <Skeleton className="h-52 rounded-3xl" />
      <Skeleton className="h-96 rounded-3xl" />
    </>
  );
}
