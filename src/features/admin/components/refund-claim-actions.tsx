"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { cancelRefundClaim, createRefundClaim, resolveRefundClaim } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { formatMoney } from "@/features/admin/format";
import type { RefundClaim } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

const num = (value: string) => {
  const clean = value.replace(/\D/g, "");
  return clean === "" ? null : Number(clean);
};

const METHODS = [
  { value: "transfer", label: "Chuyển khoản" },
  { value: "cash", label: "Tiền mặt" },
  { value: "escrow", label: "Trừ vào ký quỹ" },
];

type Result = { ok: true } | { ok: false; message: string };

/** Hộp thoại có form một bước: gọi hành động, báo lỗi tại chỗ, đóng khi xong */
function useAction() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (call: () => Promise<Result>) => {
    setBusy(true);
    setError("");
    const result = await call().catch(() => null);
    setBusy(false);
    if (!result) return (setError("Không thực hiện được. Vui lòng thử lại."), false);
    if (!result.ok) return (setError(result.message), false);
    return true;
  };
  return { error, setError, busy, run };
}

export function CreateRefundClaim() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ orderCode: "", amount: "", reason: "", dueDays: "3" });
  const { error, setError, busy, run } = useAction();
  return (
    <>
      <Button
        type="button"
        className="h-10 rounded-full bg-foreground text-background hover:bg-foreground/90"
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        <Plus aria-hidden />
        Lập yêu cầu hoàn
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-lg`}>
          <DialogHeader>
            <DialogTitle>Lập yêu cầu hoàn tiền</DialogTitle>
            <DialogDescription>
              Đối tác của đơn phải hoàn tiền cho khách trong hạn, quá hạn sẽ được đánh dấu.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() =>
                createRefundClaim({
                  orderCode: form.orderCode,
                  amount: num(form.amount),
                  reason: form.reason,
                  dueDays: Number(form.dueDays) || 3,
                }),
              ).then((ok) => {
                if (ok) {
                  setOpen(false);
                  setForm({ orderCode: "", amount: "", reason: "", dueDays: "3" });
                }
              });
            }}
          >
            <TextField
              label="Mã đơn"
              value={form.orderCode}
              onChange={(orderCode) => setForm((f) => ({ ...f, orderCode }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Số tiền cần hoàn (đ)"
                inputMode="numeric"
                value={form.amount}
                onChange={(amount) => setForm((f) => ({ ...f, amount }))}
              />
              <TextField
                label="Hạn xử lý (ngày)"
                inputMode="numeric"
                value={form.dueDays}
                onChange={(dueDays) => setForm((f) => ({ ...f, dueDays }))}
              />
            </div>
            <TextField
              label="Lý do"
              value={form.reason}
              onChange={(reason) => setForm((f) => ({ ...f, reason }))}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lập yêu cầu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RefundClaimActions({ claim }: { claim: RefundClaim }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ method: "transfer", amount: String(claim.amount), note: "" });
  const { error, setError, busy, run } = useAction();
  if (claim.status !== "open") return null;
  return (
    <span className="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        Ghi nhận đã hoàn
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => {
          if (!window.confirm(`Huỷ yêu cầu hoàn của đơn ${claim.orderCode}?`)) return;
          void run(() => cancelRefundClaim(claim.id));
        }}
      >
        Huỷ
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-lg`}>
          <DialogHeader>
            <DialogTitle>Ghi nhận đã hoàn tiền</DialogTitle>
            <DialogDescription>
              Đơn {claim.orderCode} · cần hoàn {formatMoney(claim.amount)} · {claim.partnerName}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() =>
                resolveRefundClaim(claim.id, {
                  method: form.method,
                  amount: num(form.amount),
                  note: form.note,
                }),
              ).then((ok) => ok && setOpen(false));
            }}
          >
            <SelectField
              label="Cách hoàn"
              value={form.method}
              options={METHODS}
              onChange={(method) => setForm((f) => ({ ...f, method }))}
            />
            <TextField
              label="Số tiền đã hoàn (đ)"
              inputMode="numeric"
              value={form.amount}
              onChange={(amount) => setForm((f) => ({ ...f, amount }))}
              hint={
                form.method === "escrow"
                  ? "Số tiền này sẽ bị trừ khỏi ký quỹ của đối tác."
                  : undefined
              }
            />
            <TextField
              label="Ghi chú"
              value={form.note}
              onChange={(note) => setForm((f) => ({ ...f, note }))}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Xác nhận
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </span>
  );
}
