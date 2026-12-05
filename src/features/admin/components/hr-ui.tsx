"use client";

import { useState } from "react";
import { hrCall, type HrOp } from "@/app/admin/actions";

/** Số nguyên từ ô nhập (bỏ ký tự lạ); ô trống là null */
export const toNumber = (value: string): number | null => {
  const clean = value.replace(/[^\d]/g, "");
  return clean === "" ? null : Number(clean);
};

/** Gọi một thao tác nhân sự, giữ trạng thái đang chạy và lỗi để hộp thoại hiện tại chỗ */
export function useHrCall(onDone?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const call = async (op: HrOp): Promise<boolean> => {
    setBusy(true);
    setError("");
    const result = await hrCall(op).catch(() => null);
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
