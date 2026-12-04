"use client";

import { CircleCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { acknowledgeCameraAlert } from "@/features/camera/actions";

/** Xác nhận đã kiểm tra một cảnh báo camera ngay trên dòng danh sách */
export function AlertAcknowledge({ alertId, label }: { alertId: number; label: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const acknowledge = async () => {
    setPending(true);
    setError("");
    const result = await acknowledgeCameraAlert(alertId, null).catch(() => null);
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
        onClick={() => void acknowledge()}
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Xác nhận đã kiểm tra cảnh báo ${label}`}
      >
        {pending ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <CircleCheck aria-hidden />
        )}
        Đã kiểm tra
      </Button>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
