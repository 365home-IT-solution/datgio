"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { closeRental } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

/** Đánh dấu một lượt thuê đã trả hoặc báo mất; lỗi hiện ngay dưới nút */
export function RentalActions({ id, name }: { id: number; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const act = async (mode: "return" | "lost") => {
    const ask =
      mode === "return"
        ? `Đánh dấu đã trả "${name}"?`
        : `Báo mất "${name}"? Số "đang sử dụng" của vật tư không tự trả lại, cần trừ tồn thủ công ở trang Vật tư nếu không thu hồi được.`;
    if (!window.confirm(ask)) return;
    setBusy(true);
    setError("");
    const result = await closeRental(id, mode).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.refresh();
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => void act("return")}
        >
          <Check aria-hidden />
          Đã trả
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          className="h-9 rounded-full px-3 text-sm"
          onClick={() => void act("lost")}
        >
          <TriangleAlert aria-hidden />
          Báo mất
        </Button>
      </span>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
