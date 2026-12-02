"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { cancelPackageOrder, confirmPackageOrder, rejectPackageProof } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import type { CourtPackageOrder } from "@/types/admin";

/**
 * Thao tác trên một đơn mua gói còn chờ: xem ảnh biên lai, xác nhận đã nhận tiền (kích hoạt gói), từ chối biên lai kèm lý do
 * hoặc huỷ đơn. Đơn đã thanh toán, hết hạn hay huỷ thì không còn thao tác.
 */
export function PackageOrderActions({ order }: { order: CourtPackageOrder }) {
  const [pending, setPending] = useState<"" | "confirm" | "reject" | "cancel">("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  if (order.status !== "pending") return null;
  const hasProof = order.bankTransferStatus === "pending" && order.paymentProof;

  const run = async (kind: "confirm" | "reject" | "cancel") => {
    if (
      kind === "confirm" &&
      !window.confirm(
        `Xác nhận đã nhận ${new Intl.NumberFormat("vi-VN").format(order.amount)} ₫ và kích hoạt gói cho ${order.buyerName}?`,
      )
    ) {
      return;
    }
    if (kind === "cancel" && !window.confirm(`Huỷ đơn mua gói ${order.code}?`)) return;
    setPending(kind);
    setError("");
    const result = await (
      kind === "confirm"
        ? confirmPackageOrder(order.id)
        : kind === "reject"
          ? rejectPackageProof(order.id, reason.trim())
          : cancelPackageOrder(order.id)
    ).catch(() => null);
    setPending("");
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
    else setRejecting(false);
  };

  return (
    <span className="flex flex-col items-end gap-2">
      <span className="flex flex-wrap justify-end gap-2">
        {hasProof && (
          <a
            href={`/api/admin/cccd?path=${encodeURIComponent(order.paymentProof ?? "")}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-full border px-3 text-sm hover:bg-muted"
          >
            Xem biên lai
          </a>
        )}
        <Button
          type="button"
          disabled={pending !== ""}
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => void run("confirm")}
        >
          {pending === "confirm" && <LoaderCircle aria-hidden className="animate-spin" />}
          Xác nhận đã nhận tiền
        </Button>
        {hasProof && (
          <Button
            type="button"
            variant="outline"
            disabled={pending !== ""}
            className="h-9 rounded-full px-3 text-sm"
            onClick={() => setRejecting((current) => !current)}
          >
            Từ chối biên lai
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={pending !== ""}
          className="h-9 rounded-full px-3 text-sm text-destructive"
          onClick={() => void run("cancel")}
        >
          {pending === "cancel" && <LoaderCircle aria-hidden className="animate-spin" />}
          Huỷ
        </Button>
      </span>
      {rejecting && (
        <span className="flex w-full max-w-sm items-center gap-2">
          <input
            aria-label="Lý do từ chối biên lai"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Lý do (vd sai số tiền)"
            className="h-9 min-w-0 flex-1 rounded-full border bg-background px-3 text-sm"
          />
          <Button
            type="button"
            disabled={pending !== ""}
            className="h-9 rounded-full px-3 text-sm"
            onClick={() => void run("reject")}
          >
            {pending === "reject" && <LoaderCircle aria-hidden className="animate-spin" />}
            Gửi
          </Button>
        </span>
      )}
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
