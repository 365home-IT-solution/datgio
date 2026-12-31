"use client";

import { ErrorState } from "@/components/site/error-state";

/** Lỗi ở các trang còn lại (khu đối tác, ký hợp đồng...) */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} />;
}
