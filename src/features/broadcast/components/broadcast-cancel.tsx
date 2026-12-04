"use client";

import { LoaderCircle, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cancelBroadcast } from "@/features/broadcast/actions";

/** Huỷ thông báo đã hẹn giờ mà chưa gửi, ngay trên dòng danh sách */
export function BroadcastCancel({ id, title }: { id: number; title: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const cancel = async () => {
    if (!window.confirm(`Huỷ thông báo "${title}"?`)) return;
    setPending(true);
    setError("");
    const result = await cancelBroadcast(id).catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void cancel()}
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Huỷ thông báo ${title}`}
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <X aria-hidden />}
        Huỷ
      </Button>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
