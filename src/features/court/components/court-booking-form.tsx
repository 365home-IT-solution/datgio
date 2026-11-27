"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { routes } from "@/constants/routes";
import { addDays, formatDay, formatMinute, todayVietnam } from "@/features/admin/court-booking";
import { useCustomer } from "@/features/auth/use-account";
import {
  createCourtBooking,
  loadAvailability,
  loadBookingStatus,
  quoteSlots,
} from "@/features/court/actions";
import { cn } from "@/lib/utils";
import type { CourtAvailability } from "@/services/backend/court-booking-public";
import type { CreatedBooking, PaymentStatus } from "@/services/backend/court-booking-public";

const DAYS_SHOWN = 14;
const MIN_MINUTES = 60;
const MAX_MINUTES = 8 * 60;

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const shortMoney = (value: number) => `${Math.round(value / 1000)}k`;

type Slot = { unitId: number; date: string; startMinute: number; endMinute: number };

/** Gom các ô 30 phút đã chọn thành khung giờ liền nhau theo từng sân chơi và ngày */
function toSlots(selected: Set<string>): Slot[] {
  const groups = new Map<string, number[]>();
  for (const key of selected) {
    const [date, unit, start] = key.split("|");
    const group = `${date}|${unit}`;
    groups.set(group, [...(groups.get(group) ?? []), Number(start)]);
  }
  const slots: Slot[] = [];
  for (const [group, starts] of groups) {
    const [date, unit] = group.split("|");
    starts.sort((a, b) => a - b);
    let from = starts[0];
    let prev = starts[0];
    for (const start of starts.slice(1)) {
      if (start !== prev + 30) {
        slots.push({ unitId: Number(unit), date, startMinute: from, endMinute: prev + 30 });
        from = start;
      }
      prev = start;
    }
    slots.push({ unitId: Number(unit), date, startMinute: from, endMinute: prev + 30 });
  }
  return slots.sort(
    (a, b) => a.date.localeCompare(b.date) || a.unitId - b.unitId || a.startMinute - b.startMinute,
  );
}

/**
 * Form đặt sân ở trang chi tiết sân: chọn ngày, bấm các ô 30 phút trống của từng sân chơi (liền nhau thành một khung
 * giờ, 1 đến 8 giờ), xem giá rồi tạo đơn. Khách đã đăng nhập đặt bằng tài khoản, chưa đăng nhập đặt bằng họ tên và số
 * điện thoại. Đơn được giữ 15 phút chờ thanh toán.
 */
export function CourtBookingForm({ courtId, courtName }: { courtId: number; courtName: string }) {
  const { customer } = useCustomer();
  const today = useMemo(() => todayVietnam(), []);
  const [date, setDate] = useState(today);
  const [availability, setAvailability] = useState<CourtAvailability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [unitNames, setUnitNames] = useState<Map<number, string>>(new Map());
  const [prices, setPrices] = useState<number[] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const [pending, startSubmit] = useTransition();

  const reload = useCallback(
    async (day: string) => {
      setLoadError(null);
      const result = await loadAvailability(courtId, day);
      if (result.ok) {
        setAvailability(result.data);
        setUnitNames((prev) => {
          const next = new Map(prev);
          for (const unit of result.data.units) next.set(unit.id, unit.name);
          return next;
        });
      } else {
        setAvailability(null);
        setLoadError(result.message);
      }
    },
    [courtId],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải lưới giờ của ngày vừa chọn
    void reload(date);
  }, [date, reload]);

  const slots = useMemo(() => toSlots(selected), [selected]);
  const slotsKey = JSON.stringify(slots);
  const durationError = slots.find(
    (slot) =>
      slot.endMinute - slot.startMinute < MIN_MINUTES ||
      slot.endMinute - slot.startMinute > MAX_MINUTES,
  );

  useEffect(() => {
    if (slots.length === 0 || durationError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- xoá giá cũ khi chưa có khung giờ hợp lệ
      setPrices(null);
      setQuoteError(null);
      return;
    }
    let cancelled = false;
    void quoteSlots(courtId, slots).then((result) => {
      if (cancelled) return;
      setPrices(result.ok ? result.data : null);
      setQuoteError(result.ok ? null : result.message);
    });
    return () => {
      cancelled = true;
    };
    // slotsKey đại diện cho `slots`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtId, slotsKey, durationError]);

  const total = prices?.reduce((sum, price) => sum + price, 0) ?? null;
  const starts = useMemo(() => {
    const set = new Set<number>();
    availability?.units.forEach((unit) => unit.cells.forEach((cell) => set.add(cell.start)));
    return [...set].sort((a, b) => a - b);
  }, [availability]);

  const toggle = (unitId: number, start: number) => {
    const key = `${date}|${unitId}|${start}`;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const submit = () => {
    setError(null);
    if (slots.length === 0) return setError("Chọn ít nhất một khung giờ.");
    if (durationError) return setError("Mỗi khung giờ đặt từ 1 đến 8 giờ liền nhau.");
    if (!customer && name.trim().length < 2) return setError("Nhập họ tên.");
    if (!customer && !phone.trim()) return setError("Nhập số điện thoại.");
    startSubmit(async () => {
      const result = await createCourtBooking({
        courtId,
        slots,
        name: customer?.fullName ?? name,
        phone: customer?.phone ?? phone,
        email,
        note,
      });
      if (result.ok) {
        setCreated(result.data);
        setSelected(new Set());
      } else {
        setError(result.message);
        void reload(date); // khung giờ có thể vừa bị người khác đặt
      }
    });
  };

  if (created) {
    return (
      <BookingCreated
        booking={created}
        phone={customer?.phone ?? phone}
        isCustomer={Boolean(customer)}
        onAgain={() => {
          setCreated(null);
          void reload(date);
        }}
      />
    );
  }

  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => addDays(today, index));

  return (
    <section aria-labelledby="book" className="rounded-2xl border p-5">
      <h2 id="book" className="text-xl font-semibold">
        Đặt sân
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Chọn ngày và bấm các ô giờ trống của sân chơi. Các ô liền nhau thành một khung giờ (từ 1 đến
        8 giờ).
      </p>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Chọn ngày">
        {days.map((day) => (
          <Button
            key={day}
            type="button"
            variant={day === date ? "default" : "outline"}
            aria-pressed={day === date}
            onClick={() => setDate(day)}
            className="h-auto shrink-0 flex-col gap-0 rounded-xl px-3 py-2"
          >
            <span className="text-xs">{formatDay(day).split(" ")[0]}</span>
            <span className="text-sm font-semibold">{formatDay(day).slice(3, 8)}</span>
          </Button>
        ))}
      </div>

      <div className="mt-4">
        {loadError ? (
          <p role="alert" className="text-sm text-destructive">
            {loadError}
          </p>
        ) : !availability ? (
          <p className="text-sm text-muted-foreground">Đang tải giờ trống...</p>
        ) : starts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Sân không mở cửa ngày {formatDay(date)}. Chọn ngày khác.
          </p>
        ) : (
          <div className="max-h-96 overflow-auto rounded-xl border">
            <table className="w-full min-w-[320px] text-sm">
              <thead className="sticky top-0 bg-background">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">
                    Giờ
                  </th>
                  {availability.units.map((unit) => (
                    <th key={unit.id} scope="col" className="px-2 py-2 text-center font-medium">
                      {unit.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {starts.map((start) => (
                  <tr key={start} className="border-t">
                    <th scope="row" className="px-3 py-1 text-left font-normal tabular-nums">
                      {formatMinute(start)}
                    </th>
                    {availability.units.map((unit) => {
                      const cell = unit.cells.find((item) => item.start === start);
                      if (!cell) return <td key={unit.id} className="px-2 py-1" />;
                      const key = `${date}|${unit.id}|${start}`;
                      const on = selected.has(key);
                      const free = cell.state === "free";
                      return (
                        <td key={unit.id} className="px-2 py-1 text-center">
                          <button
                            type="button"
                            disabled={!free}
                            aria-pressed={on}
                            aria-label={`${unit.name} ${formatMinute(start)}`}
                            onClick={() => toggle(unit.id, start)}
                            className={cn(
                              "h-8 w-full min-w-14 rounded-lg border text-xs tabular-nums transition-colors",
                              on
                                ? "border-primary bg-primary text-primary-foreground"
                                : free
                                  ? "hover:bg-muted"
                                  : "bg-muted text-muted-foreground line-through opacity-60",
                            )}
                          >
                            {cell.price !== null ? shortMoney(cell.price) : "-"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Giá hiển thị là giá một giờ (nghìn đồng). Ô gạch ngang là đã có người đặt hoặc đã qua.
        </p>
      </div>

      {slots.length > 0 && (
        <div className="mt-5">
          <h3 className="font-medium">Khung giờ đã chọn</h3>
          <ul className="mt-2 divide-y rounded-xl border text-sm">
            {slots.map((slot, index) => (
              <li
                key={`${slot.date}-${slot.unitId}-${slot.startMinute}`}
                className="flex justify-between gap-3 px-3 py-2"
              >
                <span>
                  {unitNames.get(slot.unitId)} · {formatDay(slot.date)} ·{" "}
                  {formatMinute(slot.startMinute)} - {formatMinute(slot.endMinute)}
                </span>
                <span className="font-medium tabular-nums">
                  {prices?.[index] !== undefined ? money(prices[index]) : "..."}
                </span>
              </li>
            ))}
          </ul>
          <FieldErrors
            errors={[durationError && "Mỗi khung giờ đặt từ 1 đến 8 giờ liền nhau.", quoteError]}
          />
          {total !== null && (
            <p className="mt-3 flex justify-between text-base font-semibold">
              <span>Tổng tiền</span>
              <span className="tabular-nums">{money(total)}</span>
            </p>
          )}
        </div>
      )}

      <div className="mt-6 space-y-3">
        {customer ? (
          <p className="text-sm text-muted-foreground">
            Đặt với tài khoản{" "}
            <span className="font-medium text-foreground">
              {customer.fullName ?? customer.phone}
            </span>
            , đơn xem được ở mục Tài khoản.
          </p>
        ) : (
          <FieldGroup>
            <FloatingField
              id="booker-name"
              label="Họ tên"
              value={name}
              onChange={setName}
              autoComplete="name"
            />
            <FloatingField
              id="booker-phone"
              label="Số điện thoại"
              value={phone}
              onChange={setPhone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
            />
            <FloatingField
              id="booker-email"
              label="Email (không bắt buộc)"
              value={email}
              onChange={setEmail}
              type="email"
              autoComplete="email"
            />
          </FieldGroup>
        )}
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ghi chú cho sân (không bắt buộc)"
          maxLength={1000}
          className="rounded-xl"
          aria-label="Ghi chú"
        />
        <FieldErrors errors={[error]} />
        <Button
          type="button"
          onClick={submit}
          disabled={pending || slots.length === 0}
          className="h-12 w-full rounded-xl"
        >
          {pending ? "Đang tạo đơn..." : `Đặt sân ${courtName}`}
        </Button>
        <p className="text-xs text-muted-foreground">
          Đơn được giữ chỗ 15 phút. Chưa thanh toán trong thời gian này, đơn sẽ tự huỷ và khung giờ
          được mở lại.
        </p>
      </div>
    </section>
  );
}

const STATUS_TEXT: Record<PaymentStatus["status"], string> = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Hoàn thành",
  cancelled: "Đã huỷ (hết hạn giữ chỗ hoặc bị huỷ)",
  no_show: "Vắng mặt",
};

/** Màn hình sau khi tạo đơn: mã đơn, số tiền, hạn thanh toán; tự hỏi lại trạng thái mỗi 10 giây khi đơn còn chờ */
function BookingCreated({
  booking,
  phone,
  isCustomer,
  onAgain,
}: {
  booking: CreatedBooking;
  phone: string;
  isCustomer: boolean;
  onAgain: () => void;
}) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const current = status ?? {
    code: booking.code,
    status: booking.status,
    payment: { total: booking.total, paid: booking.paid, dueBy: booking.dueBy },
  };

  useEffect(() => {
    if (current.status !== "pending") return;
    const timer = setInterval(() => {
      void loadBookingStatus(booking.code, phone).then((result) => {
        if (result.ok) setStatus(result.data);
      });
    }, 10_000);
    return () => clearInterval(timer);
  }, [booking.code, phone, current.status]);

  const due = current.payment.dueBy
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(current.payment.dueBy))
    : null;

  return (
    <section aria-labelledby="booked" className="rounded-2xl border p-5">
      <h2 id="booked" className="text-xl font-semibold">
        {current.status === "cancelled" ? "Đơn đã huỷ" : "Đã tạo đơn đặt sân"}
      </h2>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Mã đơn</dt>
          <dd className="font-mono font-semibold">{current.code}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Trạng thái</dt>
          <dd className="font-medium">{STATUS_TEXT[current.status]}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Tổng tiền</dt>
          <dd className="font-medium tabular-nums">{money(current.payment.total)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Đã thanh toán</dt>
          <dd className="font-medium tabular-nums">{money(current.payment.paid)}</dd>
        </div>
        {current.status === "pending" && due && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Giữ chỗ đến</dt>
            <dd className="font-medium tabular-nums">{due}</dd>
          </div>
        )}
      </dl>
      {current.status === "pending" && (
        <p className="mt-4 rounded-xl bg-muted p-3 text-sm">
          Thanh toán trực tuyến chưa được bật. Hãy liên hệ để thanh toán trước giờ giữ chỗ, kèm mã
          đơn <span className="font-mono font-semibold">{current.code}</span>.{" "}
          <Link href={routes.contact} className="font-semibold underline">
            Xem thông tin liên hệ
          </Link>
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onAgain} className="rounded-xl">
          Đặt thêm
        </Button>
        {isCustomer && (
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={routes.account}>Xem lịch sử đặt sân</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
