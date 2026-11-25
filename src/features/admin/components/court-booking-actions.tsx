"use client";

import { Ban, Check, LoaderCircle, UserX, Wallet } from "lucide-react";
import { useState } from "react";
import { cancelCourtBooking, changeCourtBooking, collectCourtBooking } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { formatMoney, fromNumber, toAmount, toText } from "@/features/admin/format";
import type { CourtBookingStatus } from "@/types/admin";
import { ChoiceField, TextAreaField, TextField } from "./form-fields";

/** Chạy một thao tác, giữ trạng thái đang xử lý và thông báo lỗi tiếng Việt */
function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<{ ok: true } | { ok: false; message: string }>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    return true;
  };
  return { pending, error, setError, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Nút ở đầu trang chi tiết: xác nhận, hoàn thành, vắng mặt, huỷ đơn (tuỳ trạng thái hiện tại) */
export function CourtBookingStatusActions({
  id,
  status,
}: {
  id: number;
  status: CourtBookingStatus;
}) {
  const { pending, error, run } = useAction();
  const move = (next: "confirmed" | "completed" | "no_show") =>
    run(() => changeCourtBooking(id, { status: next }));

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {status === "pending" && (
          <Button
            type="button"
            disabled={pending}
            onClick={() => move("confirmed")}
            className="h-11 rounded-full px-5 text-sm"
          >
            {pending ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Check aria-hidden />
            )}
            Xác nhận đơn
          </Button>
        )}
        {status === "confirmed" && (
          <>
            <Button
              type="button"
              disabled={pending}
              onClick={() => move("completed")}
              className="h-11 rounded-full px-5 text-sm"
            >
              {pending ? (
                <LoaderCircle aria-hidden className="animate-spin" />
              ) : (
                <Check aria-hidden />
              )}
              Hoàn thành
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => move("no_show")}
              className="h-11 rounded-full px-5 text-sm"
            >
              <UserX aria-hidden />
              Vắng mặt
            </Button>
          </>
        )}
        {(status === "pending" || status === "confirmed") && <CancelCourtBooking id={id} />}
      </div>
      <Alert>{error}</Alert>
    </div>
  );
}

function CancelCourtBooking({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState<number | null>(null);
  const { pending, error, run } = useAction();

  const confirm = async () => {
    let due = 0;
    const done = await run(async () => {
      const result = await cancelCourtBooking(id, reason);
      if (result.ok) due = result.data.refundDue;
      return result;
    });
    if (!done) return;
    if (due > 0) setRefund(due);
    else setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setRefund(null);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full px-5 text-sm text-destructive"
        >
          <Ban aria-hidden />
          Huỷ đơn
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        {refund === null ? (
          <>
            <DialogHeader>
              <DialogTitle>Huỷ đơn đặt sân này?</DialogTitle>
              <DialogDescription>
                Các khung giờ được trả lại cho khách khác đặt. Đơn được giữ lại với trạng thái đã
                huỷ; tiền đã thu (nếu có) cần hoàn riêng.
              </DialogDescription>
            </DialogHeader>
            <TextField
              label="Lý do huỷ"
              hint="Không bắt buộc, hiện trong chi tiết đơn."
              value={reason}
              onChange={setReason}
              maxLength={255}
            />
            <Alert>{error}</Alert>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" className="h-11 rounded-full px-5">
                  Giữ đơn
                </Button>
              </DialogClose>
              <Button
                type="button"
                onClick={confirm}
                disabled={pending}
                className="h-11 rounded-full bg-destructive px-5 text-white hover:bg-destructive/90"
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Huỷ đơn
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Đã huỷ đơn</DialogTitle>
              <DialogDescription>
                Khách đã thanh toán {formatMoney(refund)}. Số tiền này cần được hoàn cho khách (hoàn
                tiền tự động chưa có, hãy hoàn thủ công).
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" className="h-11 rounded-full px-5">
                  Đã hiểu
                </Button>
              </DialogClose>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Ghi nhận thu tiền tại quầy: số tiền (mặc định là phần còn lại) và hình thức */
export function CourtBookingCollect({ id, remaining }: { id: number; remaining: number }) {
  const [amount, setAmount] = useState(fromNumber(remaining));
  const [method, setMethod] = useState("cash");
  const [done, setDone] = useState(false);
  const { pending, error, setError, run } = useAction();

  const submit = async () => {
    const value = toAmount(amount);
    if (value === null || !Number.isInteger(value) || value <= 0) {
      return setError("Nhập số tiền hợp lệ, ví dụ 350000.");
    }
    if (value > remaining) return setError(`Tối đa còn phải thu ${formatMoney(remaining)}.`);
    const ok = await run(() =>
      collectCourtBooking(id, {
        amount: value,
        method: method === "bank_transfer" ? "bank_transfer" : "cash",
      }),
    );
    if (ok) {
      setDone(true);
      setAmount("");
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField
        label="Số tiền thu"
        suffix="đ"
        inputMode="numeric"
        value={amount}
        onChange={(value) => {
          setDone(false);
          setAmount(value);
        }}
        hint={`Còn phải thu ${formatMoney(remaining)}.`}
      />
      <ChoiceField
        label="Hình thức"
        value={method}
        onChange={(value) => value && setMethod(value)}
        options={[
          { value: "cash", label: "Tiền mặt" },
          { value: "bank_transfer", label: "Chuyển khoản" },
        ]}
      />
      <Alert>{error}</Alert>
      {done && !error && <p className="text-sm text-primary">Đã ghi nhận khoản thu.</p>}
      <Button type="submit" disabled={pending} className="h-12 rounded-xl text-base">
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Wallet aria-hidden />}
        Ghi nhận thu tiền
      </Button>
    </form>
  );
}

/** Ghi chú nội bộ của đơn (khách không thấy) */
export function CourtBookingNote({ id, initial }: { id: number; initial: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaved(false);
        setSaved(await run(() => changeCourtBooking(id, { adminNote: toText(value) })));
      }}
    >
      <TextAreaField
        label="Ghi chú nội bộ"
        hint="Chỉ nhân viên thấy."
        rows={3}
        maxLength={1000}
        value={value}
        onChange={(next) => {
          setSaved(false);
          setValue(next);
        }}
      />
      <Alert>{error}</Alert>
      <div className="flex items-center gap-3">
        <Button
          type="submit"
          variant="outline"
          disabled={pending}
          className="h-11 rounded-full px-5"
        >
          {pending && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu ghi chú
        </Button>
        {saved && <span className="text-sm text-primary">Đã lưu.</span>}
      </div>
    </form>
  );
}
