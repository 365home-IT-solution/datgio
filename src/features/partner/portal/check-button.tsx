"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { portalCheck } from "@/features/partner/portal/actions";

/** Nút Nhận sân hoặc Trả sân của một đơn; lỗi (chưa tới giờ, chưa thanh toán...) hiện ngay dưới nút */
export function CheckButton({ id, step }: { id: number; step: "in" | "out" }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant={step === "in" ? "default" : "outline"}
        disabled={pending}
        className="rounded-full"
        onClick={() =>
          start(async () => {
            setError("");
            const result = await portalCheck(id, step).catch(() => null);
            if (!result) setError("Không thực hiện được.");
            else if (!result.ok) setError(result.message);
          })
        }
      >
        {pending ? "Đang xử lý..." : step === "in" ? "Nhận sân" : "Trả sân"}
      </Button>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
