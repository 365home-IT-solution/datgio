"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import {
  endCourtWeather,
  refundAllCourtWeather,
  weatherRefundCourtBooking,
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
import { formatMoney } from "@/features/admin/format";

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Kết thúc sớm một sự kiện thời tiết; các đơn chưa xử lý không còn được hoàn tiền hay đổi lịch miễn phí */
export function CourtWeatherEnd({ id }: { id: number }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const end = async () => {
    setPending(true);
    setError("");
    const result = await endCourtWeather(id).catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-4 text-sm"
        disabled={pending}
        onClick={end}
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Kết thúc
      </Button>
      <Alert>{error}</Alert>
    </span>
  );
}

/** Hoàn tiền 100% cho mọi đơn còn bị ảnh hưởng của sự kiện; đơn chưa thanh toán chỉ bị huỷ */
export function CourtWeatherRefundAll({ id, affected }: { id: number; affected: number }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ refunded: number; refundDue: number } | null>(null);

  const confirm = async () => {
    setPending(true);
    setError("");
    const result = await refundAllCourtWeather(id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setDone(result.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setDone(null);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" className="h-9 rounded-full px-4 text-sm">
          Hoàn tiền {affected} đơn
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Hoàn tiền cả loạt do thời tiết?</DialogTitle>
          <DialogDescription>
            {done
              ? "Đã xử lý xong."
              : `Huỷ ${affected} đơn đang bị ảnh hưởng và hoàn 100% số đã thu (thành khoản hoàn chờ xử lý ở trang Hoàn tiền). Đơn chưa thanh toán chỉ bị huỷ. Không hoàn tác được.`}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <>
            <p className="rounded-2xl bg-muted p-4 text-sm">
              Đã huỷ <strong>{done.refunded}</strong> đơn, tiền hoàn chờ xử lý{" "}
              <strong>{formatMoney(done.refundDue)}</strong>.
            </p>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" className="rounded-full">
                  Đóng
                </Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <>
            <Alert>{error}</Alert>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-full">
                  Không hoàn
                </Button>
              </DialogClose>
              <Button
                type="button"
                variant="destructive"
                className="rounded-full"
                disabled={pending}
                onClick={confirm}
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Hoàn tiền {affected} đơn
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Hoàn tiền do thời tiết cho một đơn ở trang chi tiết đơn: huỷ đơn và hoàn 100% số đã thu */
export function CourtBookingWeatherRefund({ id, amount }: { id: number; amount: number }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setPending(true);
    setError("");
    const result = await weatherRefundCourtBooking(id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" className="h-10 rounded-full px-5">
          Hoàn tiền do thời tiết
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Hoàn tiền do thời tiết?</DialogTitle>
          <DialogDescription>
            {amount > 0
              ? `Huỷ đơn và hoàn ${formatMoney(amount)} (100% số đã thu) thành khoản hoàn chờ xử lý ở trang Hoàn tiền.`
              : "Đơn chưa thu tiền nên chỉ bị huỷ, không có khoản hoàn."}{" "}
            Đơn đã hoàn không nhận sân được.
          </DialogDescription>
        </DialogHeader>
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Không hoàn
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            className="rounded-full"
            disabled={pending}
            onClick={confirm}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Huỷ và hoàn tiền
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
