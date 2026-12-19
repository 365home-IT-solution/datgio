"use client";

import { ArrowLeft, Map as MapIcon, Receipt, Ticket, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/constants/routes";
import { formatDay, formatMinute } from "@/features/admin/court-booking";
import { useCustomer } from "@/features/auth/use-account";
import { loadCoachOptions } from "@/features/coach/actions";
import {
  createCourtBooking,
  loadMyCoupons,
  loadPublicCoupons,
  loadGuestPackages,
  loadUsablePackages,
  quoteOrder,
} from "@/features/court/actions";
import { BookingCreated } from "@/features/court/components/booking-created";
import { cn } from "@/lib/utils";
import type { MyCoupon, MyPackage } from "@/services/backend/account";
import type { CreatedBooking, OrderQuote } from "@/services/backend/court-booking-public";
import type { Coach } from "@/types/coach";

export type CheckoutSlot = {
  unitId: number;
  unitName: string;
  start: number;
  end: number;
  /** Giá niêm yết của khung giờ (chưa tính khuyến mãi) */
  price: number;
};

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} đ`;

/** Tổng thời lượng dạng "2h" hoặc "1h30" */
function hoursLabel(slots: CheckoutSlot[]) {
  const minutes = slots.reduce((sum, slot) => sum + (slot.end - slot.start), 0);
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest > 0 ? rest : ""}`;
}

const SECTION = "rounded-2xl bg-white/10 p-4 text-primary-foreground";
const CARD = "rounded-2xl bg-card p-4 text-sm text-card-foreground shadow-sm";
const GHOST =
  "w-full rounded-2xl border border-white/30 bg-white/5 py-3 text-center text-sm font-bold text-primary-foreground hover:bg-white/15";

/**
 * Màn "Xác nhận đặt lịch" (như `booking-checkout` của 365sport): thông tin sân, lịch đặt, mã giảm giá, huấn luyện viên,
 * gói nhiều buổi, chi tiết thanh toán, họ tên và số điện thoại, rồi Xác nhận & thanh toán. Khách đăng nhập đặt bằng
 * tài khoản; chưa đăng nhập nhập họ tên và số điện thoại. Đơn được giữ 60 phút chờ thanh toán.
 */
export function BookingCheckout({
  court,
  date,
  slots,
  skipped,
  services,
  paymentReady,
}: {
  court: { id: number; name: string; slug: string; address: string };
  date: string;
  slots: CheckoutSlot[];
  /** Số khung giờ đã chọn nhưng không còn trống nên bị bỏ */
  skipped: number;
  /** Dịch vụ của sân khách có thể thêm vào đơn */
  services: {
    id: number;
    name: string;
    unit: string | null;
    price: number;
    /** Dịch vụ cho thuê vật tư trong kho */
    rental?: boolean;
    /** Số còn cho thuê (chỉ khi `rental`) */
    stock?: number | null;
  }[];
  paymentReady: boolean;
}) {
  const router = useRouter();
  const { customer } = useCustomer();
  const customerId = customer?.id;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  // Khách vãng lai nhập đủ 10 số thì báo giá tính cả giảm giá khách quen
  const quotePhone =
    !customer && /^\d{10}$/.test(phone.replace(/\D/g, "")) ? phone.replace(/\D/g, "") : undefined;
  const [note, setNote] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [couponInput, setCouponInput] = useState("");
  const [couponError, setCouponError] = useState<string | null>(null);
  const [myCoupons, setMyCoupons] = useState<MyCoupon[]>([]);
  const [publicCoupons, setPublicCoupons] = useState<MyCoupon[]>([]);
  const [myPackages, setMyPackages] = useState<MyPackage[]>([]);
  const [guestPackages, setGuestPackages] = useState<MyPackage[]>([]);
  const [pickedPackage, setPickedPackage] = useState<number | null>(null);
  // Gói dùng được: của tài khoản đang đăng nhập, hoặc (khách vãng lai) của số điện thoại đã nhập đủ
  const usablePackages = customerId ? myPackages : quotePhone ? guestPackages : [];
  const packageId =
    pickedPackage !== null && usablePackages.some((item) => item.id === pickedPackage)
      ? pickedPackage
      : null;
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [coachId, setCoachId] = useState<number | null>(null);
  const [showCoaches, setShowCoaches] = useState(false);
  const [showServices, setShowServices] = useState(false);
  const [showRentals, setShowRentals] = useState(false);
  // Dịch vụ thường và dịch vụ cho thuê vật tư (gắn kho, có tồn riêng) tách thành hai mục như 365sport
  const plainServices = services.filter((item) => !item.rental);
  const rentals = services.filter((item) => item.rental);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const [pending, startSubmit] = useTransition();

  const request = useMemo(
    () =>
      slots.map((slot) => ({
        unitId: slot.unitId,
        date,
        startMinute: slot.start,
        endMinute: slot.end,
      })),
    [slots, date],
  );

  // Dịch vụ đã chọn dạng danh sách gửi backend, thứ tự theo danh sách của sân
  const serviceList = useMemo(
    () =>
      services
        .filter((item) => (picked[item.id] ?? 0) > 0)
        .map((item) => ({ serviceId: item.id, quantity: picked[item.id] })),
    [services, picked],
  );

  useEffect(() => {
    let cancelled = false;
    void loadPublicCoupons(court.id).then((result) => {
      if (!cancelled && result.ok) setPublicCoupons(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [court.id]);

  useEffect(() => {
    if (!customerId) return;
    let cancelled = false;
    void Promise.all([loadUsablePackages(court.id), loadMyCoupons(court.id)]).then(
      ([packages, coupons]) => {
        if (cancelled) return;
        if (packages.ok) setMyPackages(packages.data);
        if (coupons.ok) setMyCoupons(coupons.data);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [court.id, customerId]);

  useEffect(() => {
    let cancelled = false;
    void loadCoachOptions(court.id, request).then((items) => {
      if (cancelled) return;
      setCoaches(items);
      setCoachId((current) => (items.some((item) => item.id === current) ? current : null));
    });
    return () => {
      cancelled = true;
    };
  }, [court.id, request]);

  // Báo giá cả đơn (khuyến mãi, giảm nhiều khung, mã, gói, huấn luyện viên) mỗi khi đổi lựa chọn
  // Khách vãng lai: gói theo số điện thoại đã nhập (như 365sport nhận gói theo số điện thoại)
  useEffect(() => {
    if (customerId || !quotePhone) return;
    let cancelled = false;
    void loadGuestPackages(court.id, quotePhone).then((result) => {
      if (!cancelled) setGuestPackages(result.ok ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [court.id, customerId, quotePhone]);

  useEffect(() => {
    let cancelled = false;
    void quoteOrder(
      court.id,
      request,
      codes,
      packageId ?? undefined,
      coachId ?? undefined,
      serviceList,
      quotePhone,
    ).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setQuote(result.data);
      } else if (packageId !== null) {
        setPickedPackage(null);
        setCouponError(result.message);
      } else if (codes.length > 0) {
        setCodes([]);
        setCouponError(result.message);
      } else {
        setError(result.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [court.id, request, codes, packageId, coachId, serviceList, quotePhone]);

  const applyCode = async (raw: string) => {
    const code = raw.trim().toUpperCase();
    if (!code || codes.includes(code)) return;
    setCouponError(null);
    const result = await quoteOrder(
      court.id,
      request,
      [...codes, code],
      packageId ?? undefined,
      coachId ?? undefined,
      serviceList,
      quotePhone,
    );
    if (!result.ok) return setCouponError(result.message);
    setCodes([...codes, code]);
    setQuote(result.data);
    setCouponInput("");
  };

  const buyerName = customer?.fullName ?? name;
  const buyerPhone = customer?.phone ?? phone;
  const subtotal = slots.reduce((sum, slot) => sum + slot.price, 0);
  const servicesPrice = serviceList.reduce(
    (sum, line) =>
      sum + (services.find((item) => item.id === line.serviceId)?.price ?? 0) * line.quantity,
    0,
  );
  const total = quote?.total ?? subtotal + servicesPrice;
  const available = myCoupons.filter((item) => !codes.includes(item.code));
  const availablePublic = publicCoupons.filter(
    (item) => !codes.includes(item.code) && !myCoupons.some((mine) => mine.code === item.code),
  );
  const coach = coaches.find((item) => item.id === coachId) ?? null;

  const submit = () => {
    setError(null);
    if (!customer && buyerName.trim().length < 2) return setError("Nhập họ tên.");
    if (!customer && !buyerPhone.trim()) return setError("Nhập số điện thoại.");
    startSubmit(async () => {
      const result = await createCourtBooking({
        courtId: court.id,
        slots: request,
        name: buyerName,
        phone: buyerPhone,
        email: "",
        note,
        couponCodes: codes.length ? codes : undefined,
        customerPackageId: packageId ?? undefined,
        coachId: coachId ?? undefined,
        services: serviceList.length > 0 ? serviceList : undefined,
      });
      if (result.ok) setCreated(result.data);
      else setError(result.message);
    });
  };

  if (created) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <div className="rounded-2xl bg-card text-card-foreground">
          <BookingCreated
            booking={created}
            phone={buyerPhone}
            isCustomer={Boolean(customer)}
            onAgain={() => router.push(routes.home)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-4 pb-32 sm:py-6">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Quay lại"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-primary-foreground hover:bg-white/25"
        >
          <ArrowLeft aria-hidden className="size-5" />
        </button>
        <h1 className="text-base font-extrabold tracking-wide text-primary-foreground uppercase sm:text-lg">
          Xác nhận đặt lịch
        </h1>
      </div>

      {!paymentReady && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <p>
            <strong>Sân này tạm thời chưa nhận đặt trực tuyến.</strong> Chủ sân chưa thiết lập
            phương thức thanh toán. Vui lòng liên hệ chủ sân hoặc chọn sân khác.
          </p>
        </div>
      )}
      {skipped > 0 && (
        <p
          role="status"
          className="mb-3 rounded-xl bg-white/10 px-4 py-3 text-sm text-primary-foreground"
        >
          {skipped} khung giờ bạn chọn không còn trống nên đã được bỏ khỏi đơn.
        </p>
      )}

      <div className={cn(SECTION, "mb-3")}>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-300 dark:text-amber-800">
          <MapIcon aria-hidden className="size-4" /> Thông tin sân
        </p>
        <p className="text-sm">
          Tên CLB: <span className="font-bold">{court.name}</span>
        </p>
        {court.address && (
          <p className="mt-1 text-sm">
            Địa chỉ: <span className="font-semibold">{court.address}</span>
          </p>
        )}
      </div>

      <div className={cn(SECTION, "mb-3")}>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-300 dark:text-amber-800">
          <Ticket aria-hidden className="size-4" /> Thông tin lịch đặt
        </p>
        <p className="text-sm">
          Ngày: <span className="font-bold">{formatDay(date)}</span>
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          {slots.map((slot) => (
            <li key={`${slot.unitId}-${slot.start}-${slot.end}`}>
              - {court.name} - {slot.unitName}: {formatMinute(slot.start)} -{" "}
              {formatMinute(slot.end)} |{" "}
              <span className="font-bold text-amber-300 dark:text-amber-800">
                {money(slot.price)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm">
          Tổng giờ: <span className="font-bold">{hoursLabel(slots)}</span>
        </p>
      </div>

      {plainServices.length > 0 && (
        <div className="mb-3">
          <button type="button" onClick={() => setShowServices((open) => !open)} className={GHOST}>
            {showServices ? "− Ẩn danh sách dịch vụ" : "+ Thêm dịch vụ"}
          </button>
          {showServices && (
            <ul className="mt-2 divide-y rounded-2xl bg-card p-3 text-card-foreground">
              {plainServices.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.price > 0 ? money(item.price) : "Miễn phí"}
                      {item.unit && item.price > 0 ? ` / ${item.unit}` : ""}
                    </p>
                  </div>
                  <QuantityStepper
                    value={picked[item.id] ?? 0}
                    max={100}
                    label={item.name}
                    onChange={(value) => setPicked((current) => ({ ...current, [item.id]: value }))}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {rentals.length > 0 && (
        <div className="mb-3">
          <button type="button" onClick={() => setShowRentals((open) => !open)} className={GHOST}>
            {showRentals ? "− Ẩn danh sách vật tư" : "+ Thuê vật tư"}
          </button>
          {showRentals && (
            <ul className="mt-2 divide-y rounded-2xl bg-card p-3 text-card-foreground">
              {rentals.map((item) => {
                const left = item.stock ?? 0;
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.price > 0 ? money(item.price) : "Miễn phí"}
                        {item.unit && item.price > 0 ? ` / ${item.unit}` : ""}
                        {left > 0 ? ` · Còn ${left}` : " · Hết"}
                      </p>
                    </div>
                    <QuantityStepper
                      value={Math.min(picked[item.id] ?? 0, left)}
                      max={Math.min(100, left)}
                      label={item.name}
                      onChange={(value) =>
                        setPicked((current) => ({ ...current, [item.id]: value }))
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {coaches.length > 0 && (
        <div className="mb-3">
          <button type="button" onClick={() => setShowCoaches((open) => !open)} className={GHOST}>
            {showCoaches ? "− Ẩn danh sách huấn luyện viên" : "+ Thuê huấn luyện viên"}
          </button>
          {showCoaches && (
            <ul className="mt-2 divide-y rounded-2xl bg-card p-3 text-card-foreground">
              {coaches.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{item.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.specialties || "Huấn luyện theo yêu cầu"}
                    </p>
                    <p className="text-xs font-semibold text-primary">
                      {money(item.hourlyRate)} / giờ
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={coachId === item.id ? "outline" : "default"}
                    className="shrink-0 rounded-full"
                    onClick={() => setCoachId(coachId === item.id ? null : item.id)}
                  >
                    {coachId === item.id ? "Bỏ chọn" : "Chọn"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {usablePackages.length > 0 && (
        <div className={cn(CARD, "mb-3")}>
          <p className="mb-2 font-bold">Dùng gói nhiều buổi</p>
          <ul className="space-y-1.5">
            {usablePackages.map((item) => (
              <li key={item.id}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={packageId === item.id}
                    onChange={() => setPickedPackage(packageId === item.id ? null : item.id)}
                  />
                  <span>
                    {item.name}{" "}
                    <span className="text-muted-foreground">
                      (còn {item.sessionsRemaining} buổi)
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      {packageId === null && (
        <div className={cn(CARD, "mb-3")}>
          <p className="mb-2 flex items-center gap-1.5 font-bold">
            <Ticket aria-hidden className="size-4 text-primary" /> Mã giảm giá
          </p>
          {quote?.coupons.map((item) => (
            <div
              key={item.code}
              className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-primary/40 bg-primary/5 p-2.5"
            >
              <div className="min-w-0">
                <p className="font-bold text-primary">{item.code}</p>
                <p className="text-xs text-muted-foreground">
                  Bạn được giảm {money(item.discountAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCodes(codes.filter((code) => code !== item.code));
                  setCouponError(null);
                }}
                className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
              >
                Bỏ mã
              </button>
            </div>
          ))}
          {[
            { title: "Mã của bạn", list: available },
            { title: "Khuyến mãi đang chạy", list: availablePublic },
          ].map(
            ({ title, list }) =>
              list.length > 0 && (
                <div key={title} className="mb-2 space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">{title}</p>
                  {list.map((item) => (
                    <div
                      key={item.code}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-primary/50 px-2.5 py-1.5"
                    >
                      <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold tracking-wide text-primary-foreground">
                        {item.code}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs">
                        {item.name} · giảm{" "}
                        {item.type === "percentage" ? `${item.value}%` : money(item.value)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        className="shrink-0 rounded-full"
                        onClick={() => void applyCode(item.code)}
                      >
                        Dùng
                      </Button>
                    </div>
                  ))}
                </div>
              ),
          )}
          <form
            className="flex items-stretch gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void applyCode(couponInput);
            }}
          >
            <input
              value={couponInput}
              onChange={(event) => setCouponInput(event.target.value)}
              placeholder="Nhập mã giảm giá"
              aria-label="Mã giảm giá"
              className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-2 text-sm uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" className="shrink-0 rounded-lg" disabled={!couponInput.trim()}>
              Áp dụng
            </Button>
          </form>
          {couponError && (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive">
              {couponError}
            </p>
          )}
          {!customer && (
            <p className="mt-2 text-xs text-muted-foreground">
              Đăng nhập để dùng các mã giảm giá riêng của bạn.
            </p>
          )}
        </div>
      )}

      <div className={cn(CARD, "mb-3")}>
        <p className="mb-2 flex items-center gap-1.5 font-bold">
          <Receipt aria-hidden className="size-4 text-primary" /> Chi tiết thanh toán
        </p>
        <div className="space-y-1.5">
          <div className="flex justify-between gap-3">
            <span>Tiền sân ({slots.length} khung giờ)</span>
            <span className="font-semibold tabular-nums">{money(quote?.subtotal ?? subtotal)}</span>
          </div>
          {quote && quote.packageSessions > 0 && (
            <div className="flex justify-between gap-3 text-primary">
              <span>Dùng gói nhiều buổi</span>
              <span className="font-semibold">{quote.packageSessions} khung giờ</span>
            </div>
          )}
          {quote?.promotions.map((item) => (
            <div key={`p-${item.id}`} className="flex justify-between gap-3 text-primary">
              <span>{item.name}</span>
              <span className="font-semibold tabular-nums">- {money(item.discountAmount)}</span>
            </div>
          ))}
          {quote?.system.map((item) => (
            <div key={`s-${item.type}`} className="flex justify-between gap-3 text-primary">
              <span>{item.label}</span>
              <span className="font-semibold tabular-nums">- {money(item.discountAmount)}</span>
            </div>
          ))}
          {quote?.coupons.map((item) => (
            <div key={`c-${item.code}`} className="flex justify-between gap-3 text-primary">
              <span>Mã giảm giá ({item.code})</span>
              <span className="font-semibold tabular-nums">- {money(item.discountAmount)}</span>
            </div>
          ))}
          {quote?.services.map((item) => (
            <div key={`sv-${item.serviceId}`} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                {item.name} <span className="text-muted-foreground">× {item.quantity}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">+ {money(item.amount)}</span>
            </div>
          ))}
          {coach && quote && quote.coachTotal > 0 && (
            <div className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                HLV {coach.name}{" "}
                <span className="text-muted-foreground">
                  · {money(coach.hourlyRate)}/giờ × {hoursLabel(slots)}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                + {money(quote.coachTotal)}
              </span>
            </div>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between border-t pt-3">
          <span className="font-bold">Tổng thanh toán</span>
          <span className="text-base font-extrabold text-primary tabular-nums">{money(total)}</span>
        </div>
      </div>

      <div className="space-y-2">
        <FieldGroup className="bg-background text-foreground">
          <FloatingField
            id="checkout-name"
            label="Tên của bạn"
            value={buyerName}
            onChange={setName}
            disabled={Boolean(customer)}
            autoComplete="name"
          />
          <FloatingField
            id="checkout-phone"
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            value={buyerPhone}
            onChange={setPhone}
            disabled={Boolean(customer)}
            autoComplete="tel"
          />
        </FieldGroup>
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ghi chú cho sân (không bắt buộc)"
          aria-label="Ghi chú"
          maxLength={1000}
          rows={2}
          className="rounded-xl bg-background text-foreground"
        />
        {error && (
          <div className="rounded-xl bg-background p-3">
            <FieldErrors errors={[error]} className="mt-0" />
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/20 bg-primary px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="shrink-0 text-primary-foreground">
            <p className="text-xs opacity-80">Tổng thanh toán</p>
            <p className="text-base font-extrabold tabular-nums">{money(total)}</p>
          </div>
          <Button
            type="button"
            onClick={submit}
            disabled={pending || !paymentReady}
            className="h-12 flex-1 rounded-xl bg-amber-500 text-sm font-bold tracking-wide text-white uppercase hover:bg-amber-600"
          >
            {pending ? "Đang xử lý..." : "Xác nhận & thanh toán"}
          </Button>
        </div>
      </div>
    </div>
  );
}
