"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { rescheduleCourtBooking } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

/**
 * Đổi giờ / đổi sân của một đơn: chọn ngày và giờ bắt đầu mới của khung giờ sớm nhất (các khung khác dịch theo, giữ độ
 * dài), tuỳ chọn chuyển sang sân chơi khác. Như 365sport, đổi giờ không đổi tổng tiền của đơn và không hoàn hay thu chênh
 * lệch; khung giờ mới đắt hơn thì bị từ chối trừ khi tick cho phép chênh giá. Khung giờ cũ được giải phóng.
 */
export function CourtBookingReschedule({
  id,
  first,
  units,
  today,
}: {
  id: number;
  /** Khung giờ sớm nhất đang có của đơn */
  first: { date: string; startMinute: number; unitId: number };
  units: { id: number; name: string }[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(first.date);
  const [start, setStart] = useState(String(first.startMinute));
  const [unitId, setUnitId] = useState("");
  const [allowDearer, setAllowDearer] = useState(false);
  const [preview, setPreview] = useState<CourtRescheduleResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const change = (apply: () => void) => {
    apply();
    setPreview(null);
    setError("");
  };

  const reset = (next: boolean) => {
    setOpen(next);
    if (next) {
      setDate(first.date);
      setStart(String(first.startMinute));
      setUnitId("");
      setAllowDearer(false);
      setPreview(null);
      setError("");
    }
  };

  const call = async (dryRun: boolean) => {
    setPending(true);
    setError("");
    const result = await rescheduleCourtBooking(id, {
      date,
      startMinute: Number(start),
      unitId: unitId ? Number(unitId) : null,
      allowPriceDifference: allowDearer,
      dryRun,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (dryRun) setPreview(result.data);
    else setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          Đổi giờ, đổi sân
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Đổi giờ, đổi sân</DialogTitle>
          <DialogDescription>
            Chọn ngày và giờ bắt đầu mới. Mọi khung giờ của đơn dịch theo, giữ nguyên độ dài. Tổng
            tiền của đơn giữ nguyên, không thu thêm và không hoàn lại.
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
        <SelectField
          label="Sân chơi"
          value={unitId}
          onChange={(value) => change(() => setUnitId(value))}
          clearLabel="Giữ nguyên sân chơi"
          placeholder="Giữ nguyên sân chơi"
          options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
        />
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <Checkbox
            checked={allowDearer}
            onCheckedChange={(value) => change(() => setAllowDearer(value === true))}
          />
          Cho phép khung giờ mới đắt hơn khung giờ hiện tại
        </label>
        {preview && (
          <div className="flex flex-col gap-2 rounded-2xl bg-muted p-4 text-sm">
            <ul className="flex flex-col gap-1">
              {preview.slots.map((slot, index) => (
                <li key={index} className="tabular-nums">
                  {formatDay(slot.date)} · {formatRange(slot.startMinute, slot.endMinute)} ·{" "}
                  {slot.unitName} · {formatMoney(slot.price)}
                </li>
              ))}
            </ul>
            <p>
              Tổng tiền của đơn giữ nguyên: <strong>{formatMoney(preview.newTotal)}</strong>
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
              Xác nhận đổi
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
