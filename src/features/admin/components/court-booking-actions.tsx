"use client";

import { Ban, Check, LoaderCircle, LogIn, LogOut, QrCode, UserX, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  cancelCourtBooking,
  changeCourtBooking,
  checkInCourtBooking,
  checkOutCourtBooking,
  collectCourtBooking,
  completeCourtRefund,
  reviewCancelRequest,
  scanCourtBookingCheckIn,
} from "@/app/admin/actions";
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
import { routes } from "@/constants/routes";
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
  return { pending, setPending, error, setError, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/**
 * Nút ở đầu trang chi tiết theo trạng thái đơn: xác nhận (chờ thanh toán), nhận sân và vắng mặt (đã xác nhận, chưa nhận),
 * trả sân (đã nhận sân), huỷ đơn. Nhận sân ngoài khung giờ bị từ chối; nhân viên có thể bấm "Nhận sân (bỏ qua giờ)".
 */
export function CourtBookingStatusActions({
  id,
  status,
  checkedIn,
  started,
  paidAmount,
  refundPreview,
}: {
  id: number;
  status: CourtBookingStatus;
  checkedIn: boolean;
  /** Giờ chơi sớm nhất đã qua: chỉ lúc đó mới đánh dấu vắng mặt được */
  started: boolean;
  paidAmount: number;
  refundPreview: { percent: number; amount: number } | null;
}) {
  const { pending, setPending, error, setError, run } = useAction();
  const [offerForce, setOfferForce] = useState(false);
  const move = (next: "confirmed" | "no_show") =>
    run(() => changeCourtBooking(id, { status: next }));

  const checkIn = async (force: boolean) => {
    setOfferForce(false);
    setPending(true);
    setError("");
    const result = await checkInCourtBooking(id, force).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) {
      setError(result.message);
      // Ngoài khung giờ: nhân viên được phép ép để sửa sai sót
      if (result.code === "too_early" || result.code === "too_late") setOfferForce(true);
    }
  };

  const spinner = <LoaderCircle aria-hidden className="animate-spin" />;
  const open = status === "confirmed" && !checkedIn;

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
            {pending ? spinner : <Check aria-hidden />}
            Xác nhận đơn
          </Button>
        )}
        {open && (
          <>
            <Button
              type="button"
              disabled={pending}
              onClick={() => void checkIn(false)}
              className="h-11 rounded-full px-5 text-sm"
            >
              {pending ? spinner : <LogIn aria-hidden />}
              Nhận sân
            </Button>
            {started && (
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
            )}
          </>
        )}
        {status === "confirmed" && checkedIn && (
          <Button
            type="button"
            disabled={pending}
            onClick={() => run(() => checkOutCourtBooking(id))}
            className="h-11 rounded-full px-5 text-sm"
          >
            {pending ? spinner : <LogOut aria-hidden />}
            Trả sân
          </Button>
        )}
        {/* Như 365sport: chỉ đơn đã thanh toán mới có nút huỷ; đơn chưa thanh toán tự hết hạn */}
        {open && <CancelCourtBooking id={id} paidAmount={paidAmount} preview={refundPreview} />}
      </div>
      <Alert>{error}</Alert>
      {offerForce && (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => void checkIn(true)}
          className="h-10 rounded-full px-4 text-sm"
        >
          Nhận sân (bỏ qua giờ)
        </Button>
      )}
    </div>
  );
}

function CancelCourtBooking({
  id,
  paidAmount,
  preview,
}: {
  id: number;
  paidAmount: number;
  preview: { percent: number; amount: number } | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  // Như bản cũ: admin huỷ thì mặc định hoàn toàn bộ số đã thu
  const [refundText, setRefundText] = useState(() => fromNumber(paidAmount));
  const [refund, setRefund] = useState<number | null>(null);
  const { pending, error, setError, run } = useAction();

  const confirm = async () => {
    // Đơn đã thu tiền: nhập số tiền hoàn (gợi ý theo chính sách của chi nhánh), từ 0 đến số đã thu
    let amount: number | undefined;
    if (paidAmount > 0) {
      const value = toAmount(refundText) ?? 0;
      if (!Number.isInteger(value) || value < 0 || value > paidAmount) {
        return setError(`Số tiền hoàn phải từ 0 đến ${formatMoney(paidAmount)}.`);
      }
      amount = value;
    }
    let due = 0;
    const done = await run(async () => {
      const result = await cancelCourtBooking(id, reason, amount);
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
                huỷ.
              </DialogDescription>
            </DialogHeader>
            {paidAmount > 0 && (
              <TextField
                label="Số tiền hoàn cho khách"
                suffix="đ"
                inputMode="numeric"
                value={refundText}
                onChange={setRefundText}
                hint={
                  preview
                    ? `Khách đã thanh toán ${formatMoney(paidAmount)}. Admin huỷ mặc định hoàn toàn bộ số đã thanh toán, sửa được từ 0 đến số đó. (Khách tự huỷ theo chính sách của chi nhánh sẽ được hoàn ${preview.percent}% = ${formatMoney(preview.amount)}.)`
                    : `Khách đã thanh toán ${formatMoney(paidAmount)}.`
                }
              />
            )}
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
                Khoản hoàn {formatMoney(refund)} cho khách đang chờ xử lý. Sau khi hoàn tiền cho
                khách, xác nhận ở trang Hoàn tiền.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button asChild className="h-11 rounded-full px-5">
                <Link prefetch={false} href={routes.adminCourtRefunds}>
                  Mở trang Hoàn tiền
                </Link>
              </Button>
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

/**
 * Nhận sân bằng mã: nhân viên quét QR trên điện thoại của khách bằng máy quét mã (máy tự gõ nội dung vào ô rồi nhấn
 * Enter) hoặc dán nội dung mã (`SPORT365:<mã đơn>:<mã>`). Luôn phải trong khung giờ nhận sân.
 */
export function CourtCheckInScan() {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState("");
  const [done, setDone] = useState<{ id: number; code: string; name: string } | null>(null);
  const { pending, error, setError, run } = useAction();

  const submit = async () => {
    setDone(null);
    if (!payload.trim()) return setError("Nhập hoặc quét mã nhận sân của khách.");
    let found: { id: number; code: string; name: string } | null = null;
    const ok = await run(async () => {
      const result = await scanCourtBookingCheckIn(payload);
      if (result.ok) {
        found = { id: result.data.id, code: result.data.code, name: result.data.buyer.name };
      }
      return result;
    });
    if (ok && found) {
      setDone(found);
      setPayload("");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setDone(null);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5 text-sm">
          <QrCode aria-hidden />
          Nhận sân bằng mã
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Nhận sân bằng mã</DialogTitle>
          <DialogDescription>
            Quét mã QR trên điện thoại của khách (hoặc dán nội dung mã) rồi nhấn Enter. Chỉ nhận sân
            được từ 30 phút trước giờ chơi đến hết giờ.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField
            label="Nội dung mã QR"
            placeholder="SPORT365:S261125ABCDE:1A2B3C4D"
            autoFocus
            autoComplete="off"
            value={payload}
            onChange={(value) => {
              setDone(null);
              setPayload(value);
            }}
            maxLength={100}
          />
          <Alert>{error}</Alert>
          {done && (
            <p className="rounded-2xl bg-primary/10 p-4 text-sm text-primary">
              Đã nhận sân cho {done.name} (đơn {done.code}).{" "}
              <Link
                prefetch={false}
                href={routes.adminCourtBooking(done.id)}
                className="font-medium underline"
              >
                Xem đơn
              </Link>
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" className="h-11 rounded-full px-5">
                Đóng
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending} className="h-11 rounded-full px-5">
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Nhận sân
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Yêu cầu huỷ của khách: chấp nhận (huỷ thật, hoàn theo chính sách tại lúc duyệt, giải phóng giờ) hoặc từ chối
 * (đơn giữ nguyên, khách được gửi lại). Ghi chú được lưu kèm quyết định.
 */
export function CourtCancelRequestPanel({
  id,
  preview,
}: {
  id: number;
  preview: { percent: number; amount: number } | null;
}) {
  const [note, setNote] = useState("");
  const { pending, error, setError, run } = useAction();
  const [acting, setActing] = useState<"approve" | "reject" | null>(null);

  const decide = (decision: "approve" | "reject") => {
    if (decision === "reject" && toText(note) === null) {
      return setError("Nhập lý do từ chối để gửi cho khách.");
    }
    setActing(decision);
    void run(() => reviewCancelRequest(id, decision, toText(note))).then(() => setActing(null));
  };

  return (
    <div className="flex flex-col gap-4">
      <TextField
        label="Ghi chú cho khách (bắt buộc khi từ chối)"
        value={note}
        onChange={setNote}
        maxLength={500}
      />
      <Alert>{error}</Alert>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={pending}
          onClick={() => decide("approve")}
          className="h-11 rounded-full px-5 text-sm"
        >
          {pending && acting === "approve" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Check aria-hidden />
          )}
          Chấp nhận và huỷ đơn
          {preview && preview.amount > 0 ? ` (hoàn ${formatMoney(preview.amount)})` : ""}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => decide("reject")}
          className="h-11 rounded-full px-5 text-sm"
        >
          {pending && acting === "reject" && <LoaderCircle aria-hidden className="animate-spin" />}
          Từ chối
        </Button>
      </div>
    </div>
  );
}

/** Xác nhận đã hoàn tiền cho khách: chọn hình thức (tiền mặt hoặc chuyển khoản), ghi chú tuỳ chọn */
export function CourtRefundComplete({ id, amount }: { id: number; amount: number }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState("bank_transfer");
  const [note, setNote] = useState("");
  const { pending, error, run } = useAction();

  const confirm = async () => {
    const done = await run(() =>
      completeCourtRefund(id, {
        method: method === "cash" ? "cash" : "bank_transfer",
        note: toText(note),
      }),
    );
    if (done) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" className="h-9 rounded-full px-4 text-sm">
          Đánh dấu đã hoàn
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Xác nhận đã hoàn {formatMoney(amount)}?</DialogTitle>
          <DialogDescription>
            Chỉ xác nhận sau khi bạn đã chuyển tiền hoặc trả tiền mặt cho khách. Không thể xác nhận
            lại lần hai.
          </DialogDescription>
        </DialogHeader>
        <ChoiceField
          label="Hình thức hoàn tiền"
          value={method}
          onChange={(value) => value && setMethod(value)}
          options={[
            { value: "bank_transfer", label: "Chuyển khoản" },
            { value: "cash", label: "Tiền mặt" },
          ]}
        />
        <TextField
          label="Ghi chú (không bắt buộc)"
          value={note}
          onChange={setNote}
          maxLength={255}
        />
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost" className="h-11 rounded-full px-5">
              Chưa
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="h-11 rounded-full px-5"
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Xác nhận đã hoàn
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
