"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { weatherRefundCourtBooking, weatherRescheduleCourtBooking } from "@/app/admin/actions";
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
import { formatDay, formatMinute, formatRange } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import type { CourtRescheduleResult } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

const START_OPTIONS = Array.from({ length: 48 }, (_, index) => ({
  value: String(index * 30),
  label: formatMinute(index * 30),
}));

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Hoàn tiền 100% do thời tiết cho một đơn đủ điều kiện: đơn bị huỷ, số đã thu thành khoản hoàn chờ xử lý */
export function CourtBookingWeatherRefund({ id, amount }: { id: number; amount: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const refund = async () => {
    setPending(true);
    setError("");
    const result = await weatherRefundCourtBooking(id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.refresh();
  };
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          Hoàn tiền {formatMoney(amount)}
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Hoàn tiền do thời tiết</DialogTitle>
          <DialogDescription>
            Đơn bị huỷ, khung giờ được trả lại và {formatMoney(amount)} (100% số đã thu) thành khoản
            hoàn chờ xử lý ở trang Hoàn tiền.
          </DialogDescription>
        </DialogHeader>
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Đóng
            </Button>
          </DialogClose>
          <Button type="button" className="rounded-full" disabled={pending} onClick={refund}>
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Xác nhận hoàn tiền
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Đổi lịch do thời tiết: chọn ngày và giờ bắt đầu mới của khung giờ sớm nhất (các khung khác dịch theo), tuỳ chọn phí đổi
 * lịch cộng vào tổng tiền như một khoản phụ thu phải thu thêm. Xem trước rồi mới xác nhận.
 */
export function CourtBookingWeatherReschedule({
  id,
  first,
  today,
}: {
  id: number;
  first: { date: string; startMinute: number };
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(first.date);
  const [start, setStart] = useState(String(first.startMinute));
  const [fee, setFee] = useState("0");
  const [preview, setPreview] = useState<CourtRescheduleResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const change = (apply: () => void) => {
    apply();
    setPreview(null);
    setError("");
  };

  const call = async (dryRun: boolean) => {
    const amount = Number(fee.replace(/[.,\s]/g, "") || "0");
    if (!Number.isInteger(amount) || amount < 0) return setError("Phí đổi lịch là số nguyên từ 0.");
    setPending(true);
    setError("");
    const result = await weatherRescheduleCourtBooking(id, {
      date,
      startMinute: Number(start),
      fee: amount,
      dryRun,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (dryRun) return setPreview(result.data);
    setOpen(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          Đổi lịch do thời tiết
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Đổi lịch do thời tiết</DialogTitle>
          <DialogDescription>
            Chọn ngày giờ mới còn trống. Tổng tiền giữ nguyên; nhập phí đổi lịch nếu muốn thu thêm
            (0 là miễn phí).
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Ngày mới"
            type="date"
            min={today}
            value={date}
            onChange={(value) => change(() => setDate(value))}
          />
          <SelectField
            label="Giờ bắt đầu mới"
            value={start}
            onChange={(value) => change(() => setStart(value))}
            options={START_OPTIONS}
          />
        </div>
        <TextField
          label="Phí đổi lịch"
          suffix="đ"
          inputMode="numeric"
          value={fee}
          onChange={(value) => change(() => setFee(value))}
        />
        {preview && (
          <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4 text-sm">
            <ul className="flex flex-col gap-1">
              {preview.slots.map((slot, index) => (
                <li key={index} className="tabular-nums">
                  {formatDay(slot.date)} · {formatRange(slot.startMinute, slot.endMinute)} ·{" "}
                  {slot.unitName}
                </li>
              ))}
            </ul>
            <p>
              Tổng tiền sau đổi lịch: <strong>{formatMoney(preview.newTotal)}</strong>
            </p>
          </div>
        )}
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Đóng
            </Button>
          </DialogClose>
          {preview ? (
            <Button
              type="button"
              className="rounded-full"
              disabled={pending}
              onClick={() => call(false)}
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Xác nhận đổi lịch
            </Button>
          ) : (
            <Button
              type="button"
              className="rounded-full"
              disabled={pending || !date}
              onClick={() => call(true)}
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Xem trước
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
