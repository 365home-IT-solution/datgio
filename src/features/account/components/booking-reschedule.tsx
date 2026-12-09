"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rescheduleMyBooking } from "@/features/account/booking-actions";
import { formatDay, formatMinute } from "@/features/admin/court-booking";
import type { RescheduleResult } from "@/services/backend/account";

/** Giờ bắt đầu chọn được: mỗi 30 phút từ 05:00 đến 23:00 */
const STARTS = Array.from({ length: 37 }, (_, i) => 300 + i * 30);

/**
 * Đổi giờ đơn đã thanh toán (tối đa một lần, trước giờ chơi ít nhất 6 giờ, khung mới không đắt hơn): chọn ngày và giờ
 * bắt đầu mới, xem trước các khung giờ rồi xác nhận. Điều kiện do backend kiểm tra.
 */
export function BookingReschedule({ code, today }: { code: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [startMinute, setStartMinute] = useState(STARTS[26] ?? 1080);
  const [preview, setPreview] = useState<RescheduleResult | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (dryRun: boolean) =>
    start(async () => {
      setMessage(null);
      const result = await rescheduleMyBooking(code, date, startMinute, dryRun).catch(() => null);
      if (!result) return setMessage({ ok: false, text: "Không đổi được. Vui lòng thử lại." });
      if (!result.ok) {
        setPreview(null);
        return setMessage({ ok: false, text: result.message });
      }
      if (dryRun) return setPreview(result.data);
      setPreview(null);
      setOpen(false);
      setMessage({ ok: true, text: "Đã đổi giờ." });
    });
  const change = () => {
    setPreview(null);
    setMessage(null);
  };

  return (
    <div className="space-y-3">
      {!open ? (
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => setOpen(true)}
        >
          Đổi giờ
        </Button>
      ) : (
        <div className="space-y-3 rounded-2xl border p-4">
          <p className="text-sm text-muted-foreground">
            Đổi được một lần, trước giờ chơi ít nhất 6 giờ, khung giờ mới không đắt hơn. Tổng tiền
            giữ nguyên.
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Ngày mới
              <Input
                type="date"
                min={today}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  change();
                }}
                className="h-11 w-44"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Giờ bắt đầu
              <select
                value={startMinute}
                onChange={(event) => {
                  setStartMinute(Number(event.target.value));
                  change();
                }}
                className="h-11 w-32 rounded-lg border bg-background px-3"
              >
                {STARTS.map((minute) => (
                  <option key={minute} value={minute}>
                    {formatMinute(minute)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {preview?.slots && (
            <ul className="rounded-xl bg-muted p-3 text-sm">
              {preview.slots.map((slot, index) => (
                <li key={index}>
                  {slot.unitName}: {formatDay(slot.date)}, {formatMinute(slot.startMinute)} -{" "}
                  {formatMinute(slot.endMinute)}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="rounded-xl"
              disabled={pending || !date}
              onClick={() => run(!preview)}
            >
              {pending ? "Đang xử lý..." : preview ? "Xác nhận đổi giờ" : "Xem trước"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setOpen(false);
                change();
              }}
            >
              Thôi
            </Button>
          </div>
        </div>
      )}
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={message.ok ? "text-sm" : "text-sm text-destructive"}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
