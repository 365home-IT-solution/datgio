"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { formatMinute } from "@/features/admin/court-booking";
import {
  addGuestExtra,
  loadAvailability,
  loadCourtServices,
  renewGuestExtraQr,
} from "@/features/court/actions";
import type { CourtAvailability } from "@/services/backend/court-booking-public";
import { TransferPanel } from "@/features/court/components/transfer-panel";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

type Service = { id: number; name: string; unit: string | null; price: number };
type SlotPick = {
  unitId: number;
  unitName: string;
  date: string;
  startMinute: number;
  endMinute: number;
  price: number | null;
};

/**
 * Khách vãng lai tự đặt thêm dịch vụ vào đơn đã thanh toán (như 365sport): chọn dịch vụ của sân, khoản phát sinh hiện ra kèm
 * QR chuyển khoản có hạn 15 phút; tiền về đúng số thì hệ thống tự ghi nhận. QR hết hạn thì tạo lại.
 */
export function OrderExtraPanel({
  code,
  phone,
  courtSlug,
  courtId,
  today,
}: {
  code: string;
  phone: string;
  courtSlug: string;
  courtId: number;
  /** Hôm nay (YYYY-MM-DD, giờ Việt Nam): ngày sớm nhất chọn thêm được */
  today: string;
}) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [diff, setDiff] = useState<number | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [date, setDate] = useState(today);
  const [availability, setAvailability] = useState<CourtAvailability | null>(null);
  const [cells, setCells] = useState<Map<string, SlotPick>>(new Map());
  const [loadingDay, setLoadingDay] = useState(true);

  // Lưới giờ trống của ngày đang chọn
  useEffect(() => {
    let cancelled = false;
    void loadAvailability(courtId, date).then((result) => {
      if (cancelled) return;
      setLoadingDay(false);
      if (result.ok) setAvailability(result.data);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, date]);

  const changeDay = (value: string) => {
    if (!value) return;
    setLoadingDay(true);
    setDate(value);
  };

  const toggleCell = (pick: SlotPick) =>
    setCells((prev) => {
      const next = new Map(prev);
      const key = `${pick.date}|${pick.unitId}|${pick.startMinute}|${pick.endMinute}`;
      if (next.has(key)) next.delete(key);
      else next.set(key, pick);
      return next;
    });

  useEffect(() => {
    let cancelled = false;
    void loadCourtServices(courtSlug).then((result) => {
      if (cancelled) return;
      if (result.ok) setServices(result.data);
      else setError(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [courtSlug]);

  const picked = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => ({ serviceId: Number(id), quantity }));
  const preview = picked.reduce(
    (sum, item) =>
      sum +
      item.quantity * (services?.find((service) => service.id === item.serviceId)?.price ?? 0),
    0,
  );

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await addGuestExtra(
        code,
        phone,
        picked,
        [...cells.values()].map(({ unitId, date: day, startMinute, endMinute }) => ({
          unitId,
          date: day,
          startMinute,
          endMinute,
        })),
      );
      if (!result.ok) return setError(result.message);
      setDiff(result.data.diff);
      setQuantities({});
      setCells(new Map());
      setVersion((value) => value + 1);
    });
  };

  const renew = () => {
    setError(null);
    startTransition(async () => {
      const result = await renewGuestExtraQr(code, phone);
      if (!result.ok) return setError(result.message);
      setDiff(result.data.diff);
      setVersion((value) => value + 1);
    });
  };

  const slotTotal = [...cells.values()].reduce((sum, item) => sum + (item.price ?? 0), 0);
  const canSubmit = picked.length > 0 || cells.size > 0;

  return (
    <div className="mt-3 rounded-xl border p-3">
      <p className="text-sm font-medium">Đặt thêm dịch vụ và khung giờ</p>
      {services === null && !error && (
        <p className="mt-2 text-sm text-muted-foreground">Đang tải dịch vụ...</p>
      )}
      {services && services.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {services.map((service) => (
            <li key={service.id} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="block truncate">{service.name}</span>
                <span className="text-xs text-muted-foreground">
                  {money(service.price)}
                  {service.unit ? ` / ${service.unit}` : ""}
                </span>
              </span>
              <QuantityStepper
                value={quantities[service.id] ?? 0}
                min={0}
                max={100}
                label={service.name}
                onChange={(next) => setQuantities((prev) => ({ ...prev, [service.id]: next }))}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 border-t pt-3">
        <label htmlFor={`extra-day-${code}`} className="text-sm">
          Thêm khung giờ ngày
        </label>
        <input
          id={`extra-day-${code}`}
          type="date"
          min={today}
          value={date}
          onChange={(event) => changeDay(event.target.value)}
          className="ml-2 h-9 rounded-lg border bg-background px-2 text-sm"
        />
        {loadingDay && <p className="mt-2 text-xs text-muted-foreground">Đang tải giờ trống...</p>}
        {availability?.units.map((unit) => {
          const free = unit.cells.filter((cell) => cell.state === "free");
          if (free.length === 0) return null;
          return (
            <div key={unit.id} className="mt-2">
              <p className="text-xs text-muted-foreground">{unit.name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {free.map((cell) => {
                  const pick: SlotPick = {
                    unitId: unit.id,
                    unitName: unit.name,
                    date,
                    startMinute: cell.start,
                    endMinute: cell.end,
                    price: cell.price,
                  };
                  const key = `${date}|${unit.id}|${cell.start}|${cell.end}`;
                  const on = cells.has(key);
                  return (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={on ? "default" : "outline"}
                      aria-pressed={on}
                      className="h-8 rounded-lg px-2 text-xs"
                      onClick={() => toggleCell(pick)}
                    >
                      {formatMinute(cell.start)} - {formatMinute(cell.end)}
                    </Button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {cells.size > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Đã chọn {cells.size} khung giờ. Tiền khung giờ thêm tính theo bảng giá và khuyến mãi lúc
            đặt
            {slotTotal > 0 ? ` (tối đa ${money(slotTotal)})` : ""}.
          </p>
        )}
      </div>
      {canSubmit && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-sm tabular-nums">
            {picked.length > 0 ? `Dịch vụ tạm tính: ${money(preview)}` : "Chỉ thêm khung giờ"}
          </span>
          <Button
            type="button"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={submit}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Đặt thêm
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {diff !== null && diff > 0 && (
        <div className="mt-3">
          <p className="text-sm">
            Khoản phát sinh còn phải chuyển: <strong className="tabular-nums">{money(diff)}</strong>
            . Mã QR có hạn 15 phút.
          </p>
          <TransferPanel key={version} code={code} phone={phone} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2 rounded-lg"
            disabled={pending}
            onClick={renew}
          >
            Tạo lại mã QR
          </Button>
        </div>
      )}
    </div>
  );
}
