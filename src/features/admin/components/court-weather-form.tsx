"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { saveCourtWeather } from "@/app/admin/actions";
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
import { toText } from "@/features/admin/format";
import { SelectField, SwitchRow, TextField } from "./form-fields";

const toMinute = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return hour * 60 + minute;
};

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/**
 * Khai báo sự kiện thời tiết xấu cho một sân thể thao trong một khoảng ngày (và giờ). Đơn có khung giờ rơi vào đó được
 * hoàn tiền 100% hoặc đổi lịch miễn phí. Sau khi khai báo cho biết số đơn bị ảnh hưởng.
 */
export function CourtWeatherForm({
  courts,
  today,
}: {
  courts: { id: number; name: string }[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [courtId, setCourtId] = useState("");
  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const [allDay, setAllDay] = useState(true);
  const [from, setFrom] = useState("06:00");
  const [to, setTo] = useState("22:00");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [affected, setAffected] = useState<number | null>(null);

  const reset = (next: boolean) => {
    setOpen(next);
    if (next) {
      setDateFrom(today);
      setDateTo(today);
      setError("");
      setAffected(null);
    }
  };

  const submit = async () => {
    if (!courtId) return setError("Chọn sân.");
    if (dateTo < dateFrom) return setError("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    if (!allDay && toMinute(from) >= toMinute(to)) {
      return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    }
    setPending(true);
    setError("");
    const result = await saveCourtWeather({
      courtId: Number(courtId),
      dateFrom,
      dateTo,
      startMinute: allDay ? 0 : toMinute(from),
      endMinute: allDay ? 1440 : toMinute(to),
      reason: toText(reason),
    }).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setReason("");
    setAffected(result.data.affectedBookings);
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button type="button" className="h-10 rounded-full px-5 text-sm">
          Khai báo thời tiết xấu
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Khai báo thời tiết xấu</DialogTitle>
          <DialogDescription>
            Đơn có khung giờ rơi vào khoảng này được hoàn tiền 100% hoặc đổi lịch miễn phí. Bạn hoàn
            tiền cả loạt hoặc để khách tự chọn.
          </DialogDescription>
        </DialogHeader>
        {affected !== null ? (
          <>
            <p className="rounded-2xl bg-muted p-4 text-sm">
              Đã khai báo. Có <strong>{affected}</strong> đơn đang bị ảnh hưởng. Hoàn tiền cả loạt ở
              danh sách sự kiện, hoặc để khách tự chọn hoàn tiền hay đổi lịch.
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
            <SelectField
              label="Sân"
              value={courtId}
              onChange={setCourtId}
              options={courts.map((court) => ({ value: String(court.id), label: court.name }))}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="Từ ngày"
                type="date"
                min={today}
                value={dateFrom}
                onChange={setDateFrom}
              />
              <TextField
                label="Đến ngày"
                type="date"
                min={dateFrom || today}
                value={dateTo}
                onChange={setDateTo}
              />
            </div>
            <SwitchRow label="Cả ngày" checked={allDay} onCheckedChange={setAllDay} />
            {!allDay && (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Từ giờ" type="time" value={from} onChange={setFrom} />
                <TextField label="Đến giờ" type="time" value={to} onChange={setTo} />
              </div>
            )}
            <TextField
              label="Lý do (vd mưa lớn, bão)"
              value={reason}
              onChange={setReason}
              maxLength={255}
            />
            <Alert>{error}</Alert>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button type="button" className="rounded-full" disabled={pending} onClick={submit}>
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Khai báo
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
