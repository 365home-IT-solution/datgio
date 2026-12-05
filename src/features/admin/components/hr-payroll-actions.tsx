"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useHrCall } from "./hr-ui";

/** Chốt kỳ lương (lưu phiếu lương cố định) hoặc mở lại kỳ đã chốt */
export function HrPeriodActions({
  partnerId,
  month,
  periodId,
  closed,
}: {
  partnerId: string;
  month: string;
  periodId: number | null;
  closed: boolean;
}) {
  const router = useRouter();
  const { busy, error, call } = useHrCall(() => router.refresh());
  const confirmText = closed
    ? `Mở lại kỳ lương ${month}? Phiếu lương đã lưu sẽ bị xoá và tính lại.`
    : `Chốt bảng lương ${month}? Sau khi chốt sẽ không sửa được chấm công của tháng.`;
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        disabled={busy || (closed && periodId === null)}
        className="h-10 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
        onClick={() => {
          if (!window.confirm(confirmText)) return;
          void call(
            closed && periodId !== null
              ? { op: "payrollReopen", id: periodId }
              : { op: "payrollClose", body: { partnerId, month } },
          );
        }}
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        {closed ? "Mở lại kỳ lương" : "Chốt bảng lương"}
      </Button>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Đánh dấu đã trả lương cho một phiếu (tiền mặt hoặc chuyển khoản) */
export function HrPayButtons({ slipId }: { slipId: number }) {
  const router = useRouter();
  const { busy, error, call } = useHrCall(() => router.refresh());
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex gap-2">
        {(["cash", "transfer"] as const).map((method) => (
          <Button
            key={method}
            type="button"
            variant="outline"
            disabled={busy}
            className="h-8 rounded-full px-3 text-xs"
            onClick={() => void call({ op: "payrollPay", id: slipId, method })}
          >
            {method === "cash" ? "Tiền mặt" : "Chuyển khoản"}
          </Button>
        ))}
      </span>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
