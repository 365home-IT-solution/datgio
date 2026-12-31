"use client";

import { ErrorState } from "@/components/site/error-state";
import { routes } from "@/constants/routes";

/** Lỗi ở các trang quản trị: vẫn giữ menu, nút về trang tổng quan */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState error={error} retry={retry} homeHref={routes.admin} homeLabel="Về tổng quan" />
  );
}
