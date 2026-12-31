"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { routes } from "@/constants/routes";
import { formatMinute } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { DISCOUNT_BORDER } from "@/lib/slot-price";
import { portalCreateBooking, portalPreviewBooking } from "@/features/partner/portal/actions";
import type { PortalCalendar } from "@/services/backend/partner-portal";
import { cn } from "@/lib/utils";

type Pick = { unitId: number; start: number; end: number };
const keyOf = (pick: Pick) => `${pick.unitId}|${pick.start}`;

/** Chữ cho ô không chọn được, như chú thích lịch đặt của khách */
const CELL_LABEL: Record<string, string> = {
  past: "Hết giờ",
  booked: "Đã đặt",
  held: "Đang giữ",
  blocked: "Khoá",
};

/** Tạo đơn tại quầy: chọn các khung giờ còn trống trên lưới, nhập khách và số tiền đã thu */
export function CounterBookingForm({
  courtId,
  date,
  grid,
}: {
  courtId: number;
  date: string;
  grid: PortalCalendar;
}) {
  const [picked, setPicked] = useState<Pick[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [paid, setPaid] = useState("");
  const [method, setMethod] = useState<"cash" | "bank_transfer">("cash");
  const [total, setTotal] = useState<number | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const slots = picked.map((pick) => ({
    unitId: pick.unitId,
    date,
    startMinute: pick.start,
    endMinute: pick.end,
  }));

  // Giá chính xác (đã áp khuyến mãi) lấy từ backend mỗi khi đổi khung giờ đã chọn
  useEffect(() => {
    if (picked.length === 0) return;
    let stale = false;
    void portalPreviewBooking({
      courtId,
      slots,
      buyer: { name: "Khách", phone: "0900000000" },
      status: "pending",
      paidAmount: 0,
      paymentMethod: "cash",
      services: [],
    })
      .then((result) => {
        if (!stale) setTotal(result.ok ? result.total : null);
      })
      .catch(() => {
        if (!stale) setTotal(null);
      });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slots suy ra từ picked, courtId và date
  }, [picked, courtId, date]);

  const toggle = (pick: Pick) =>
    setPicked((current) =>
      current.some((item) => keyOf(item) === keyOf(pick))
        ? current.filter((item) => keyOf(item) !== keyOf(pick))
        : [...current, pick],
    );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    if (picked.length === 0) return setMessage({ ok: false, text: "Chọn ít nhất một khung giờ." });
    const paidAmount = Number(paid.replace(/\D/g, "")) || 0;
    start(async () => {
      const result = await portalCreateBooking({
        courtId,
        slots,
        buyer: { name: name.trim(), phone: phone.replace(/\s/g, "") },
        note: note.trim() || undefined,
        status: paidAmount > 0 ? "confirmed" : "pending",
        paidAmount,
        paymentMethod: method,
        services: [],
      }).catch(() => null);
      if (!result) return setMessage({ ok: false, text: "Không tạo được đơn, vui lòng thử lại." });
      if (!result.ok) return setMessage({ ok: false, text: result.message });
      setMessage({ ok: true, text: `Đã tạo đơn ${result.code}.` });
      setPicked([]);
      setTotal(null);
      setName("");
      setPhone("");
      setNote("");
      setPaid("");
    });
  };

  const taken = (unitId: number, start: number, end: number) =>
    grid.bookings.some(
      (item) => item.unitId === unitId && item.startMinute < end && item.endMinute > start,
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {grid.units.map((unit) => (
          <section key={unit.id} className="rounded-2xl border bg-card p-3">
            <h2 className="mb-2 font-semibold">{unit.name}</h2>
            <ul className="flex flex-col gap-1.5">
              {unit.cells.map((cell) => {
                const pick = { unitId: unit.id, start: cell.start, end: cell.end };
                const free = cell.state === "free" && !taken(unit.id, cell.start, cell.end);
                const on = picked.some((item) => keyOf(item) === keyOf(pick));
                return (
                  <li key={`${cell.start}-${cell.end}`}>
                    <Button
                      type="button"
                      size="sm"
                      variant={on ? "default" : "outline"}
                      disabled={!free}
                      aria-pressed={on}
                      onClick={() => toggle(pick)}
                      className={cn(
                        "w-full justify-between rounded-lg",
                        !free && "bg-muted",
                        free && !on && (cell.discount ?? 0) > 0 && DISCOUNT_BORDER,
                      )}
                    >
                      <span className="tabular-nums">
                        {formatMinute(cell.start)} - {formatMinute(cell.end)}
                      </span>
                      <span className="flex items-center gap-2">
                        {free
                          ? formatMoney(Math.max(0, cell.price - (cell.discount ?? 0)))
                          : (CELL_LABEL[cell.state] ?? "Đã đặt")}
                        {free && (cell.discount ?? 0) > 0 && (
                          <s className="text-xs font-normal text-muted-foreground">
                            {formatMoney(cell.price)}
                          </s>
                        )}
                      </span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          {picked.length === 0
            ? "Chọn khung giờ trên lưới."
            : `Đã chọn ${picked.length} khung giờ${total === null ? "" : ` · ${formatMoney(total)}`}`}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cb-name">Họ tên khách</Label>
          <Input
            id="cb-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-12 text-base"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cb-phone">Số điện thoại</Label>
          <Input
            id="cb-phone"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0912 345 678"
            className="h-12 text-base"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cb-paid">Số tiền đã thu (để trống nếu chưa thu)</Label>
          <Input
            id="cb-paid"
            inputMode="numeric"
            value={paid}
            onChange={(event) => setPaid(event.target.value)}
            className="h-12 text-base"
          />
        </div>
        <div className="flex gap-2" role="group" aria-label="Hình thức thu">
          {(
            [
              ["cash", "Tiền mặt"],
              ["bank_transfer", "Chuyển khoản"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={method === value ? "default" : "outline"}
              aria-pressed={method === value}
              onClick={() => setMethod(value)}
              className="rounded-full"
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="cb-note">Ghi chú</Label>
          <Input
            id="cb-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={1000}
            className="h-12 text-base"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="h-12 rounded-xl px-6 text-base"
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Tạo đơn
          </Button>
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={message.ok ? "text-sm text-primary" : "text-sm text-destructive"}
            >
              {message.text}{" "}
              {message.ok && (
                <Link prefetch={false} href={routes.partnerBookings} className="underline">
                  Xem danh sách đơn
                </Link>
              )}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
