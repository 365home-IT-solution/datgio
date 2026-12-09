"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cmsCall, type CmsOp } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

/** Số nguyên từ ô nhập (bỏ ký tự lạ); ô trống là null */
export const toInt = (value: string): number | null => {
  const clean = value.replace(/[^\d]/g, "");
  return clean === "" ? null : Number(clean);
};

/** Gọi một thao tác nội dung, giữ trạng thái đang chạy và lỗi để hộp thoại hiện tại chỗ */
export function useCmsCall(onDone?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const call = async (op: CmsOp): Promise<boolean> => {
    setBusy(true);
    setError("");
    const result = await cmsCall(op).catch(() => null);
    setBusy(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    onDone?.();
    return true;
  };
  return { busy, error, setError, call };
}

/** Nút xoá có hỏi lại; lỗi (vd đang được dùng) hiện ngay cạnh nút */
export function CmsDeleteButton({
  resource,
  id,
  label,
}: {
  resource: string;
  id: number;
  label: string;
}) {
  const router = useRouter();
  const { busy, error, call } = useCmsCall(() => router.refresh());
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        aria-label={`Xoá ${label}`}
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => {
          if (window.confirm(`Xoá "${label}"?`)) void call({ op: "delete", resource, id });
        }}
      >
        {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
      </Button>
      {error && (
        <span role="alert" className="max-w-56 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

/** Nút thêm dòng ở cuối một danh sách trong hộp thoại */
export function AddRowButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      className="h-10 self-start rounded-full"
      onClick={onClick}
    >
      <Plus aria-hidden />
      {children}
    </Button>
  );
}
