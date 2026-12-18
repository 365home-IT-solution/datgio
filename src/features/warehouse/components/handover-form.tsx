"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextField } from "@/features/admin/components/form-fields";
import { formatDateTime } from "@/features/admin/format";
import { confirmHandover } from "@/features/warehouse/actions";
import { formatQty, parseQty } from "@/features/warehouse/format";
import { HANDOVER_LABELS, type StockCheck } from "@/types/warehouse";

/**
 * Xác nhận bàn giao ca (như hành động "Xác nhận bàn giao" của phiếu kiểm kê ở 365sport): ca sau đếm lại các vật tư của
 * phiếu, mặc định bằng số đã đếm; chỉ sửa dòng nào đếm ra khác. Chỉ đối chiếu, không tự chỉnh tồn kho: lệch thật thì
 * lập phiếu kiểm kê mới.
 */
export function HandoverForm({ check }: { check: StockCheck }) {
  const [counts, setCounts] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      check.items.map((line) => [line.id, String(line.handoverQuantity ?? line.actualQuantity)]),
    ),
  );
  const [note, setNote] = useState(check.handoverNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async () => {
    const items = check.items.map((line) => ({
      lineId: line.id,
      handoverQuantity: parseQty(counts[line.id] ?? ""),
    }));
    if (
      items.some((item) => item.handoverQuantity === null || Number.isNaN(item.handoverQuantity))
    ) {
      return setError("Số đếm lại ở mọi dòng là số không âm.");
    }
    setBusy(true);
    setError("");
    setMessage("");
    const result = await confirmHandover(check.id, { note: note.trim() || null, items }).catch(
      () => null,
    );
    setBusy(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setMessage(
      result.data.handoverStatus === "discrepancy"
        ? "Đã ghi nhận: có lệch bàn giao."
        : "Đã xác nhận bàn giao khớp.",
    );
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-background p-5 md:p-8">
      <div>
        <h2 className="text-lg font-semibold">Bàn giao ca</h2>
        <p className="text-sm text-muted-foreground">
          Ca sau đếm lại các vật tư của phiếu này. Chỉ đối chiếu, không tự chỉnh tồn kho; nếu lệch
          thật hãy lập phiếu kiểm kê mới.
        </p>
        {check.handoverStatus && (
          <p className="mt-2 text-sm font-medium">
            {HANDOVER_LABELS[check.handoverStatus] ?? check.handoverStatus}
            {check.handoverConfirmedBy ? ` · ${check.handoverConfirmedBy}` : ""}
            {check.handoverConfirmedAt ? ` · ${formatDateTime(check.handoverConfirmedAt)}` : ""}
          </p>
        )}
      </div>
      <ul className="flex flex-col divide-y">
        {check.items.map((line) => {
          const counted = parseQty(counts[line.id] ?? "");
          const diff =
            counted === null || Number.isNaN(counted) ? 0 : counted - line.actualQuantity;
          return (
            <li
              key={line.id}
              className="grid grid-cols-[minmax(0,1fr)] gap-2 py-3 md:grid-cols-[minmax(0,1fr)_8rem_8rem_8rem] md:items-center"
            >
              <span className="min-w-0 truncate text-sm font-medium">{line.itemName}</span>
              <span className="text-sm text-muted-foreground">
                Đã đếm {formatQty(line.actualQuantity)}
              </span>
              <Input
                aria-label={`Số đếm lại ${line.itemName}`}
                inputMode="decimal"
                value={counts[line.id] ?? ""}
                onChange={(event) =>
                  setCounts((current) => ({ ...current, [line.id]: event.target.value }))
                }
                className="h-11 rounded-xl"
              />
              <span
                className={
                  diff === 0
                    ? "text-sm text-muted-foreground"
                    : "text-sm font-medium text-destructive"
                }
              >
                {diff === 0 ? "Khớp" : `Lệch ${diff > 0 ? "+" : ""}${formatQty(diff)}`}
              </span>
            </li>
          );
        })}
      </ul>
      <TextField label="Ghi chú bàn giao" value={note} onChange={setNote} maxLength={2000} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {message && !error && (
        <p role="status" className="text-sm font-medium">
          {message}
        </p>
      )}
      <Button
        type="button"
        disabled={busy}
        onClick={() => void submit()}
        className="h-12 self-start rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Xác nhận bàn giao
      </Button>
    </section>
  );
}
