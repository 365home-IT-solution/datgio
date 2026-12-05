"use client";

import { Ban, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { removeStaff, suspendStaff } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import type { StaffUser } from "@/types/admin";

/** Tạm ngưng / mở lại và xoá một tài khoản nhân viên; lỗi hiện ngay dưới nút */
export function StaffStatusButtons({ user }: { user: StaffUser }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = user.fullName ?? user.email ?? "nhân viên";

  const run = async (action: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(true);
    setError("");
    const result = await action().catch(() => null);
    setBusy(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message ?? "Không thực hiện được.");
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
          aria-label={`${user.suspended ? "Mở lại" : "Tạm ngưng"} ${name}`}
          onClick={() => {
            const ask = user.suspended
              ? `Mở lại tài khoản ${name}?`
              : `Tạm ngưng ${name}? Họ sẽ không đăng nhập được cho đến khi mở lại.`;
            if (window.confirm(ask)) void run(() => suspendStaff(user.id, !user.suspended));
          }}
        >
          {user.suspended ? <RotateCcw aria-hidden /> : <Ban aria-hidden />}
          {user.suspended ? "Mở lại" : "Ngưng"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`Xoá ${name}`}
          onClick={() => {
            if (window.confirm(`Xoá tài khoản ${name}? Không hoàn tác được.`)) {
              void run(() => removeStaff(user.id));
            }
          }}
        >
          <Trash2 aria-hidden />
        </Button>
      </span>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
