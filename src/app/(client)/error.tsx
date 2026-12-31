"use client";

import { ErrorState } from "@/components/site/error-state";

/** Lỗi ở các trang khách: vẫn giữ header và chân trang của website */
export default function ClientError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} />;
}
