"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { approveCourtTransfer, rejectCourtTransfer } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/features/admin/format";
import { TextField } from "./form-fields";

/**
 * Duyệt biên lai chuyển khoản (như approveBankTransfer và rejectBankTransfer của 365sport): xem ảnh khách tải lên, đối chiếu
 * với sao kê rồi duyệt (ghi nhận tiền và xác nhận đơn) hoặc từ chối kèm lý do (khách tải lại, đơn không bị huỷ).
 */
export function CourtBookingProof({
  id,
  path,
  due,
}: {
  id: number;
  path: string;
  /** Số tiền sẽ được ghi nhận khi duyệt */
  due: number;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"" | "approve" | "reject">("");
  const [error, setError] = useState("");

  const run = async (kind: "approve" | "reject") => {
    setPending(kind);
    setError("");
    const result = await (
      kind === "approve" ? approveCourtTransfer(id) : rejectCourtTransfer(id, reason.trim())
    ).catch(() => null);
    setPending("");
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh riêng tư qua route admin, không tối ưu được */}
      <img
        src={`/api/admin/cccd?path=${encodeURIComponent(path)}`}
        alt="Ảnh biên lai chuyển khoản của khách"
        className="max-h-96 w-full rounded-2xl border bg-muted object-contain"
      />
      <p className="text-sm text-muted-foreground">
        Duyệt sẽ ghi nhận <strong className="text-foreground">{formatMoney(due)}</strong> chuyển
        khoản và xác nhận đơn. Hãy đối chiếu số tiền với sao kê trước.
      </p>
      <TextField
        label="Lý do từ chối (nếu từ chối)"
        value={reason}
        onChange={setReason}
        maxLength={500}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          className="rounded-full"
          disabled={pending !== ""}
          onClick={() => run("approve")}
        >
          {pending === "approve" && <LoaderCircle aria-hidden className="animate-spin" />}
          Duyệt biên lai
        </Button>
        <Button
          type="button"
          variant="outline"
          className="rounded-full text-destructive"
          disabled={pending !== ""}
          onClick={() => run("reject")}
        >
          {pending === "reject" && <LoaderCircle aria-hidden className="animate-spin" />}
          Từ chối
        </Button>
      </div>
    </div>
  );
}
