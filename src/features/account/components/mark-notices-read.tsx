"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { readCourtNotifications } from "@/features/account/court-actions";

/** Đánh dấu đã đọc mọi thông báo; làm số "chưa đọc" về 0 */
export function MarkNoticesRead() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      const result = await readCourtNotifications().catch(() => null);
      setError(result && result.ok ? null : (result?.message ?? "Không thực hiện được."));
    });

  return (
    <div className="flex items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-xl"
        disabled={pending}
        onClick={submit}
      >
        {pending ? "Đang lưu..." : "Đánh dấu đã đọc tất cả"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
