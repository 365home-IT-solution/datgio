"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { createCourtBookingPayos } from "@/app/admin/actions";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/features/admin/format";

/**
 * Tạo link thanh toán PayOS cho đơn để gửi khách (như thu tiền bằng PayOS của 365sport). Khách thanh toán xong, webhook tự ghi
 * nhận và đơn chuyển sang đã xác nhận. Bấm lại thì dùng lại link còn hạn cùng số tiền.
 */
export function CourtBookingPayos({ bookingId, amount }: { bookingId: number; amount: number }) {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const create = async () => {
    setPending(true);
    setError("");
    const result = await createCourtBookingPayos(bookingId).catch(() => null);
    setPending(false);
    if (!result) return setError("Không tạo được link. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setLink(result.data.checkoutUrl);
  };

  return (
    <div className="flex w-full flex-col gap-2 text-sm">
      <p className="text-muted-foreground">Thu {formatMoney(amount)} qua PayOS</p>
      <Button
        type="button"
        variant="outline"
        className="h-10 self-start rounded-full"
        disabled={pending}
        onClick={() => void create()}
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Tạo link PayOS
      </Button>
      {link && (
        <p className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-medium">{link}</span>
          <CopyButton value={link} label="link PayOS" />
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
