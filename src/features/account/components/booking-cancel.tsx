"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cancelMyBooking } from "@/features/account/booking-actions";
import type { CancelPreview } from "@/services/backend/account";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/**
 * Huỷ đơn: đơn chưa thanh toán huỷ ngay; đơn đã thanh toán gửi yêu cầu để chi nhánh duyệt, hiện trước phần trăm và số
 * tiền được hoàn nếu huỷ lúc này. Phải bấm xác nhận lần hai.
 */
export function BookingCancel({ code, preview }: { code: string; preview: CancelPreview }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!preview.canCancel) {
    return preview.reason ? (
      <p className="text-sm text-muted-foreground">{preview.reason}</p>
    ) : null;
  }

  const submit = () =>
    start(async () => {
      const result = await cancelMyBooking(code, reason).catch(() => null);
      if (!result) return setMessage({ ok: false, text: "Không huỷ được. Vui lòng thử lại." });
      if (!result.ok) return setMessage({ ok: false, text: result.message });
      setOpen(false);
      setMessage({
        ok: true,
        text: preview.immediate ? "Đã huỷ đơn." : "Đã gửi yêu cầu huỷ, chờ chi nhánh duyệt.",
      });
    });

  return (
    <div className="space-y-3">
      {!open ? (
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => setOpen(true)}
        >
          {preview.immediate ? "Huỷ đơn" : "Yêu cầu huỷ đơn"}
        </Button>
      ) : (
        <div className="space-y-3 rounded-2xl border p-4">
          <p className="text-sm">
            {preview.immediate
              ? "Đơn chưa thanh toán sẽ được huỷ ngay và khung giờ mở lại."
              : `Huỷ lúc này được hoàn ${preview.refundPercent}% (${money(preview.refundAmount)}). Số hoàn tính theo thời điểm chi nhánh duyệt.`}
          </p>
          <Textarea
            value={reason}
            maxLength={255}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Lý do (không bắt buộc)"
            aria-label="Lý do huỷ"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={pending}
              onClick={submit}
            >
              {pending ? "Đang gửi..." : "Xác nhận huỷ"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setOpen(false)}
            >
              Thôi
            </Button>
          </div>
        </div>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
