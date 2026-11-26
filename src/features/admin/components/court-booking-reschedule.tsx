"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { rescheduleCourtBooking } from "@/app/admin/actions";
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

/**
 * Đổi giờ / đổi sân của một đơn: chọn ngày và giờ bắt đầu mới của khung giờ sớm nhất (các khung khác dịch theo, giữ độ
 * dài), tuỳ chọn chuyển sang sân chơi khác. Bấm "Xem giá mới" để thấy tổng tiền mới và khoản hoàn (nếu có) rồi mới xác
 * nhận. Khung giờ cũ được giải phóng; khoản đã thu dư ra thành khoản hoàn chờ xử lý ở trang Hoàn tiền.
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
      dryRun,
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (dryRun) setPreview(result.data);
    else setOpen(false);
  };

  const diff = preview ? preview.newTotal - preview.oldTotal : 0;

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
            Chọn ngày và giờ bắt đầu mới. Mọi khung giờ của đơn dịch theo, giữ nguyên độ dài. Giá
            tính lại theo bảng giá hiện hành, chênh lệch thu thêm hoặc hoàn lại.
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
              Tổng tiền: {formatMoney(preview.oldTotal)} thành{" "}
              <strong>{formatMoney(preview.newTotal)}</strong>
              {diff !== 0 && ` (${diff > 0 ? "tăng" : "giảm"} ${formatMoney(Math.abs(diff))})`}
            </p>
            {preview.refundDue > 0 && (
              <p>
                Đã thu dư <strong>{formatMoney(preview.refundDue)}</strong>: tạo khoản hoàn chờ xử
                lý ở trang Hoàn tiền.
              </p>
            )}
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
              Xem giá mới
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
