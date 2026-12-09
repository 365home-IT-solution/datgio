"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { TransferPanel } from "@/features/court/components/transfer-panel";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { routes } from "@/constants/routes";
import { addDays, formatDay, formatMinute, todayVietnam } from "@/features/admin/court-booking";
import { useCustomer } from "@/features/auth/use-account";
import { useCourtEvents } from "@/features/court/use-court-events";
import {
  quoteOrder,
  registerWaitlist,
  createCourtBooking,
  loadAvailability,
  loadBookingStatus,
  loadUsablePackages,
  quoteSlots,
} from "@/features/court/actions";
import { loadCoachOptions } from "@/features/coach/actions";
import { cn } from "@/lib/utils";
import type { MyPackage } from "@/services/backend/account";
import type { Coach } from "@/types/coach";
import type { CourtAvailability, OrderQuote } from "@/services/backend/court-booking-public";
import type { CreatedBooking, PaymentStatus } from "@/services/backend/court-booking-public";

const DAYS_SHOWN = 14;
const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const shortMoney = (value: number) => `${Math.round(value / 1000)}k`;

type Slot = { unitId: number; date: string; startMinute: number; endMinute: number };

/** Khoá của một ô đã chọn: ngày, sân chơi, giờ bắt đầu và kết thúc của khung giờ */
const cellId = (date: string, unitId: number, start: number, end: number) =>
  `${date}|${unitId}|${start}|${end}`;

/** Các ô đã chọn → mỗi ô là một khung giờ của đơn (như 365sport: mỗi khung giờ là một mục riêng) */
function toSlots(selected: Set<string>): Slot[] {
  return [...selected]
    .map((key) => {
      const [date, unit, start, end] = key.split("|");
      return { unitId: Number(unit), date, startMinute: Number(start), endMinute: Number(end) };
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.unitId - b.unitId || a.startMinute - b.startMinute,
    );
}

/**
 * Form đặt sân ở trang chi tiết sân: chọn ngày, bấm các khung giờ cố định còn trống của từng sân chơi (mỗi khung có giá
 * riêng), xem giá rồi tạo đơn. Khách đã đăng nhập đặt bằng tài khoản, chưa đăng nhập đặt bằng họ tên và số
 * điện thoại. Đơn được giữ 60 phút chờ thanh toán.
 */
export function CourtBookingForm({ courtId, courtName }: { courtId: number; courtName: string }) {
  const { customer } = useCustomer();
  const today = useMemo(() => todayVietnam(), []);
  // Lịch đặt sân ở trang chủ chuyển sang đây kèm ngày và các khung giờ đã chọn: `?date=YYYY-MM-DD&slots=sân:bắt-đầu:kết-thúc,...`
  const search = useSearchParams();
  const presetDate = search.get("date");
  const [date, setDate] = useState(() =>
    presetDate && /^\d{4}-\d{2}-\d{2}$/.test(presetDate) && presetDate >= today
      ? presetDate
      : today,
  );
  const [availability, setAvailability] = useState<CourtAvailability | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => {
    const keys = new Set<string>();
    if (!presetDate || !/^\d{4}-\d{2}-\d{2}$/.test(presetDate)) return keys;
    for (const part of (search.get("slots") ?? "").split(",").slice(0, 20)) {
      const [unit, start, end] = part.split(":").map(Number);
      if ([unit, start, end].every((n) => Number.isInteger(n) && n >= 0)) {
        keys.add(cellId(presetDate, unit, start, end));
      }
    }
    return keys;
  });
  const [unitNames, setUnitNames] = useState<Map<number, string>>(new Map());
  const [prices, setPrices] = useState<number[] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [waitNotice, setWaitNotice] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [orderQuote, setOrderQuote] = useState<OrderQuote | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [myPackages, setMyPackages] = useState<MyPackage[]>([]);
  const [packageId, setPackageId] = useState<number | null>(null);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [coachId, setCoachId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const [pending, startSubmit] = useTransition();

  const reload = useCallback(
    async (day: string, quiet = false) => {
      if (!quiet) setLoadError(null);
      const result = await loadAvailability(courtId, day);
      // Tải lại nền (thời gian thực) thất bại thì giữ lưới đang hiện, không xoá
      if (quiet && !result.ok) return;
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

  // Gói nhiều buổi còn dùng được của khách đăng nhập tại sân này
  const customerId = customer?.id;
  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    void loadUsablePackages(courtId).then((result) => {
      if (!cancelled && result.ok) setMyPackages(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId, customerId]);

  // Thời gian thực: có người đặt hoặc huỷ thì tải lại lưới của ngày đang xem
  const dateRef = useRef(date);
  const selectedRef = useRef(selected);
  useEffect(() => {
    dateRef.current = date;
    selectedRef.current = selected;
  });
  useCourtEvents(courtId, () => void reload(dateRef.current, true));

  // Ô đang chọn mà vừa bị người khác lấy thì bỏ chọn và báo
  useEffect(() => {
    if (!availability || created) return;
    const free = new Set<string>();
    for (const unit of availability.units) {
      for (const cell of unit.cells) {
        if (cell.state === "free") {
          free.add(cellId(availability.date, unit.id, cell.start, cell.end));
        }
      }
    }
    const lost = [...selectedRef.current].filter(
      (key) => key.startsWith(`${availability.date}|`) && !free.has(key),
    );
    if (lost.length === 0) return;
    setSelected((prev) => new Set([...prev].filter((key) => !lost.includes(key))));
    setWaitNotice("Có khung giờ bạn chọn vừa được người khác đặt, đã bỏ chọn khung giờ đó.");
  }, [availability, created]);

  const slots = useMemo(() => toSlots(selected), [selected]);
  const slotsKey = JSON.stringify(slots);

  useEffect(() => {
    if (slots.length === 0) {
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
  }, [courtId, slotsKey]);

  const total = prices?.reduce((sum, price) => sum + price, 0) ?? null;
  // Hàng của bảng: mỗi khung giờ khác nhau (giờ bắt đầu và kết thúc) của mọi sân chơi
  const rows = useMemo(() => {
    const map = new Map<string, { start: number; end: number }>();
    availability?.units.forEach((unit) =>
      unit.cells.forEach((cell) => map.set(`${cell.start}-${cell.end}`, cell)),
    );
    return [...map.values()].sort((a, b) => a.start - b.start || a.end - b.end);
  }, [availability]);

  /** Ô đã kín: khách đăng nhập đăng ký báo khi có chỗ trống */
  const wait = async (unitId: number, timeSlotId: number) => {
    setWaitNotice(null);
    const result = await registerWaitlist(unitId, date, timeSlotId);
    setWaitNotice(result.ok ? result.data.message : result.message);
  };

  const toggle = (unitId: number, start: number, end: number) => {
    const key = cellId(date, unitId, start, end);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Huấn luyện viên còn rảnh ở các khung giờ đã chọn (bỏ người đang bận)
  useEffect(() => {
    let cancelled = false;
    void loadCoachOptions(courtId, slots).then((items) => {
      if (cancelled) return;
      setCoaches(items);
      setCoachId((current) => (items.some((item) => item.id === current) ? current : null));
    });
    return () => {
      cancelled = true;
    };
    // slotsKey đại diện cho `slots`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtId, slotsKey]);

  // Báo giá cả đơn (khuyến mãi, giảm nhiều khung, mã) mỗi khi đổi khung giờ hoặc mã
  useEffect(() => {
    if (slots.length === 0) return;
    let cancelled = false;
    void quoteOrder(courtId, slots, codes, packageId ?? undefined, coachId ?? undefined).then(
      (result) => {
        if (cancelled) return;
        if (result.ok) setOrderQuote(result.data);
        else if (packageId !== null) {
          setPackageId(null);
          setCouponError(result.message);
        } else if (codes.length > 0) {
          setCodes([]);
          setCouponError(result.message);
        }
      },
    );
    return () => {
      cancelled = true;
    };
    // slotsKey đại diện cho `slots`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courtId, slotsKey, codes, packageId, coachId]);

  const addCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code || codes.includes(code) || slots.length === 0) return;
    setCouponError(null);
    const result = await quoteOrder(
      courtId,
      slots,
      [...codes, code],
      packageId ?? undefined,
      coachId ?? undefined,
    );
    if (!result.ok) return setCouponError(result.message);
    setCodes([...codes, code]);
    setOrderQuote(result.data);
    setCouponInput("");
  };

  const removeCoupon = (code: string) => {
    setCodes(codes.filter((item) => item !== code));
    setCouponError(null);
  };

  const submit = () => {
    setError(null);
    if (slots.length === 0) return setError("Chọn ít nhất một khung giờ.");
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
        couponCodes: codes.length ? codes : undefined,
        customerPackageId: packageId ?? undefined,
        coachId: coachId ?? undefined,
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
        Chọn ngày rồi bấm các khung giờ còn trống của sân chơi. Mỗi khung giờ có giá riêng.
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
        ) : rows.length === 0 ? (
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
                {rows.map((row) => (
                  <tr key={`${row.start}-${row.end}`} className="border-t">
                    <th scope="row" className="px-3 py-1 text-left font-normal tabular-nums">
                      {formatMinute(row.start)} - {formatMinute(row.end)}
                    </th>
                    {availability.units.map((unit) => {
                      const cell = unit.cells.find(
                        (item) => item.start === row.start && item.end === row.end,
                      );
                      if (!cell) return <td key={unit.id} className="px-2 py-1" />;
                      const key = cellId(date, unit.id, row.start, row.end);
                      const on = selected.has(key);
                      const free = cell.state === "free";
                      const waitable =
                        !free &&
                        Boolean(customer) &&
                        (cell.state === "booked" || cell.state === "held");
                      return (
                        <td key={unit.id} className="px-2 py-1 text-center">
                          <button
                            type="button"
                            disabled={!free && !waitable}
                            title={waitable ? "Đã kín. Bấm để báo khi có chỗ trống" : undefined}
                            aria-pressed={on}
                            aria-label={`${unit.name} ${formatMinute(row.start)} - ${formatMinute(row.end)}`}
                            onClick={() =>
                              waitable
                                ? void wait(unit.id, cell.timeSlotId)
                                : toggle(unit.id, row.start, row.end)
                            }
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
          Giá hiển thị là giá của cả khung giờ (nghìn đồng). Ô gạch ngang là đã có người đặt hoặc đã
          qua.{customer ? " Bấm vào ô đã kín để được báo khi có chỗ trống." : ""}
        </p>
        {waitNotice && (
          <p role="status" className="mt-2 rounded-xl bg-muted p-3 text-sm">
            {waitNotice}
          </p>
        )}
      </div>

      {slots.length > 0 && (
        <div className="mt-5">
          <h3 className="font-medium">Khung giờ đã chọn</h3>
          <ul className="mt-2 divide-y rounded-xl border text-sm">
            {slots.map((slot, index) => (
              <li
                key={`${slot.date}-${slot.unitId}-${slot.startMinute}-${slot.endMinute}`}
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
          <FieldErrors errors={[quoteError]} />
          {total !== null && (
            <p className="mt-3 flex justify-between text-base font-semibold">
              <span>Tổng tiền</span>
              <span className="tabular-nums">{money(total)}</span>
            </p>
          )}
          {total !== null &&
            slots.length > 0 &&
            orderQuote &&
            (orderQuote.subtotal - orderQuote.total > 0 || orderQuote.packageSessions > 0) && (
              <>
                {orderQuote.packageSessions > 0 && (
                  <p className="mt-2 flex justify-between text-sm text-muted-foreground">
                    <span>Gói nhiều buổi chi trả</span>
                    <span className="tabular-nums">{orderQuote.packageSessions} khung giờ</span>
                  </p>
                )}
                {orderQuote.promotions.map((item) => (
                  <p
                    key={item.id}
                    className="mt-2 flex justify-between text-sm text-muted-foreground"
                  >
                    <span>{item.name}</span>
                    <span className="tabular-nums">- {money(item.discountAmount)}</span>
                  </p>
                ))}
                {orderQuote.system.map((item) => (
                  <p
                    key={item.label}
                    className="mt-2 flex justify-between text-sm text-muted-foreground"
                  >
                    <span>{item.label}</span>
                    <span className="tabular-nums">- {money(item.discountAmount)}</span>
                  </p>
                ))}
                {orderQuote.coupons.map((item) => (
                  <p
                    key={item.code}
                    className="mt-2 flex justify-between text-sm text-muted-foreground"
                  >
                    <span>Mã {item.code}</span>
                    <span className="tabular-nums">- {money(item.discountAmount)}</span>
                  </p>
                ))}
                <p className="mt-2 flex justify-between text-base font-semibold">
                  <span>Còn phải trả</span>
                  <span className="tabular-nums">{money(orderQuote.total)}</span>
                </p>
              </>
            )}
        </div>
      )}

      <div className="mt-6 space-y-3">
        {myPackages.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Dùng gói nhiều buổi</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn gói nhiều buổi">
              {myPackages.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant={packageId === item.id ? "default" : "outline"}
                  size="sm"
                  className="h-auto rounded-xl px-3 py-2 text-left"
                  aria-pressed={packageId === item.id}
                  onClick={() => {
                    setCouponError(null);
                    setPackageId(packageId === item.id ? null : item.id);
                  }}
                >
                  {item.name} (còn {item.sessionsRemaining} buổi)
                </Button>
              ))}
            </div>
          </div>
        )}
        {coaches.length > 0 && slots.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Thuê huấn luyện viên</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn huấn luyện viên">
              {coaches.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant={coachId === item.id ? "default" : "outline"}
                  size="sm"
                  className="h-auto rounded-xl px-3 py-2 text-left"
                  aria-pressed={coachId === item.id}
                  onClick={() => setCoachId(coachId === item.id ? null : item.id)}
                >
                  {item.name} ({money(item.hourlyRate)}/giờ)
                </Button>
              ))}
            </div>
            {coachId !== null && orderQuote && orderQuote.coachTotal > 0 && (
              <p className="flex justify-between text-sm text-muted-foreground">
                <span>Tiền thuê huấn luyện viên</span>
                <span className="tabular-nums">{money(orderQuote.coachTotal)}</span>
              </p>
            )}
            {coachId !== null && orderQuote && (
              <p className="flex justify-between text-base font-semibold">
                <span>Tổng cần thanh toán</span>
                <span className="tabular-nums">{money(orderQuote.total)}</span>
              </p>
            )}
          </div>
        )}
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={couponInput}
              onChange={(event) => setCouponInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void addCoupon();
                }
              }}
              placeholder="Mã giảm giá"
              aria-label="Mã giảm giá"
              maxLength={50}
              className="h-12 min-w-0 flex-1 rounded-xl border bg-background px-4 text-base uppercase"
            />
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-xl px-5"
              disabled={!couponInput.trim() || slots.length === 0}
              onClick={() => void addCoupon()}
            >
              Áp dụng
            </Button>
          </div>
          {codes.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {codes.map((code) => (
                <li key={code}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                    aria-label={`Bỏ mã ${code}`}
                    onClick={() => removeCoupon(code)}
                  >
                    {code} ×
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <FieldErrors errors={[couponError]} />
        </div>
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
          Đơn được giữ chỗ 60 phút. Chưa thanh toán trong thời gian này, đơn sẽ tự huỷ và khung giờ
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
      {current.status === "pending" && <TransferPanel code={current.code} phone={phone} />}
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
