import { FormSkeleton } from "@/features/admin/components/form-skeleton";

/**
 * Suspense boundary riêng cho trang này: chuyển giữa các trang cùng segment (danh sách → thêm → sửa)
 * giữ nguyên segment cha, nên loading.tsx của cha không bao trang này khi điều hướng.
 */
export default function Loading() {
  return <FormSkeleton />;
}
