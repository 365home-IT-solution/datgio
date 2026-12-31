"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { routes } from "@/constants/routes";
import { addDays, formatDay, formatMinute, todayVietnam } from "@/features/admin/court-booking";
import { useCustomer } from "@/features/auth/use-account";
import { loadAvailability, registerWaitlist } from "@/features/court/actions";
import { CourtPackageShop } from "@/features/court/components/court-package-shop";
import { foldText } from "@/lib/text";
import { DISCOUNT_BORDER, shortMoney } from "@/lib/slot-price";
import { cn } from "@/lib/utils";
import type { CourtAvailability } from "@/services/backend/court-booking-public";

export type BoardCourt = {
  id: number;
  name: string;
  slug: string;
  unitCount: number;
  provinceName?: string | null;
};

/** Slug khu vực của tỉnh/thành (khớp `slugify` của backend: bỏ dấu, chữ thường, gạch ngang) */
const provinceSlug = (name: string) =>
  foldText(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
/** Bề rộng một phút trên lưới (px) */
const PX_PER_MINUTE = 1.4;
const LEGEND = [
  { label: "Trống", box: "bg-card border" },
  { label: "Đang giảm giá", box: DISCOUNT_BORDER },
  { label: "Đã đặt", box: "bg-orange-500 border-orange-500" },
  { label: "Khoá", box: "bg-muted-foreground/40 border-transparent" },
  { label: "Hết giờ", box: "bg-muted border-transparent" },
  { label: "Đang chọn", box: "bg-green-500 border-green-600" },
] as const;

const key = (unit: number, start: number, end: number) => `${unit}:${start}:${end}`;

/**
 * Lịch đặt sân trực tuyến ở trang chủ (như home-booking-board của 365sport): chọn chi nhánh, chọn ngày, bấm các ô giờ
 * còn trống trên lưới của từng sân chơi, xem tổng giờ và tiền rồi bấm Tiếp theo để sang trang Xác nhận đặt lịch.
 */
/**
 * `single`: bảng của đúng một chi nhánh (trang chi nhánh `/branch/{slug}` của 365sport): không có hàng chọn chi nhánh và
 * liên kết "Xem tất cả chi nhánh".
 */
export function BookingBoard({
  courts,
  single = false,
}: {
  courts: BoardCourt[];
  single?: boolean;
}) {
  const today = useMemo(() => todayVietnam(), []);
  const { customer } = useCustomer();
  const [waitNotice, setWaitNotice] = useState<string | null>(null);
  const [courtId, setCourtId] = useState(courts[0]?.id ?? 0);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<{
    court: number;
    date: string;
    value: CourtAvailability;
  } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Liên kết "Đặt lại" ở trang tài khoản mang theo ?date=YYYY-MM-DD
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("date");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc địa chỉ trình duyệt chỉ có sau khi mount
    if (wanted && /^\d{4}-\d{2}-\d{2}$/.test(wanted) && wanted > today) setDate(wanted);
  }, [today]);

  const loading = data === null || data.court !== courtId || data.date !== date;
  useEffect(() => {
    let cancelled = false;
    void loadAvailability(courtId, date)
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setFailed(null);
          setData({ court: courtId, date, value: result.data });
        } else setFailed(result.message);
      })
      .catch(() => !cancelled && setFailed("Không tải được lịch. Vui lòng thử lại."));
    return () => {
      cancelled = true;
    };
  }, [courtId, date]);

  const court = courts.find((item) => item.id === courtId);
  const units = data && !loading ? data.value.units : [];

  const minStart = Math.min(
    ...units.flatMap((unit) => unit.cells.map((cell) => cell.start)),
    24 * 60,
  );
  const maxEnd = Math.max(...units.flatMap((unit) => unit.cells.map((cell) => cell.end)), 0);
  const hours =
    maxEnd > minStart
      ? Array.from(
          { length: Math.ceil((maxEnd - minStart) / 60) },
          (_, i) => Math.floor(minStart / 60) * 60 + i * 60,
        ).filter((hour) => hour < maxEnd)
      : [];

  const cells = units.flatMap((unit) =>
    unit.cells.map((cell) => ({ ...cell, unitId: unit.id, unitName: unit.name })),
  );
  // Mở lịch ở khung còn trống sớm nhất (không có thì khung chưa qua đầu tiên), để điện thoại không mở ở 05:00 toàn ô đã qua
  const firstOpen = Math.min(
    ...(cells.some((cell) => cell.state === "free")
      ? cells.filter((cell) => cell.state === "free")
      : cells.filter((cell) => cell.state !== "past")
    ).map((cell) => cell.start),
    24 * 60,
  );
  const scrollTo =
    !loading && firstOpen < 24 * 60
      ? {
          left: Math.max(0, (firstOpen - minStart) * PX_PER_MINUTE - 8),
          key: `${courtId}-${date}`,
        }
      : null;
  const chosen = cells.filter((cell) => selected.has(key(cell.unitId, cell.start, cell.end)));
  const totalMinutes = chosen.reduce((sum, cell) => sum + (cell.end - cell.start), 0);
  const totalMoney = chosen.reduce(
    (sum, cell) => sum + Math.max(0, (cell.price ?? 0) - (cell.discount ?? 0)),
    0,
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 20) next.add(id);
      return next;
    });
  const reset = () => setSelected(new Set());
  /** Ô đã kín: khách đăng nhập đăng ký báo khi có chỗ trống */
  const wait = async (unitId: number, timeSlotId: number) => {
    setWaitNotice(null);
    const result = await registerWaitlist(unitId, date, timeSlotId);
    setWaitNotice(result.ok ? result.data.message : result.message);
  };
  const next = routes.checkout(
    court?.slug ?? "",
    date,
    chosen.map((cell) => key(cell.unitId, cell.start, cell.end)).join(","),
  );

  // Như 365sport ("/s/<tỉnh>?view=branches"): xem các chi nhánh của tỉnh/thành đang chọn
  const allBranchesHref = court?.provinceName
    ? routes.area(provinceSlug(court.provinceName))
    : routes.areas;

  if (courts.length === 0) return null;
  return (
    <section aria-labelledby="home-board" className="rounded-3xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="home-board" className="text-xl font-semibold sm:text-2xl">
            {single ? `Lịch đặt sân ${court?.name ?? ""}` : "Lịch đặt sân trực tuyến"}
          </h2>
          <p className="text-sm text-muted-foreground">Xem giờ trống và đặt lịch nhanh chóng</p>
        </div>
        {!single && (
          <Link href={allBranchesHref} className="text-sm font-medium underline underline-offset-4">
            Xem tất cả chi nhánh
          </Link>
        )}
        {single && <CourtPackageShop key={courtId} courtId={courtId} />}
      </div>

      {!single && (
        <DragScrollRow label="Chi nhánh" className="mt-4 gap-2 pb-1">
          {courts.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === courtId}
              onClick={() => {
                setCourtId(item.id);
                reset();
              }}
              className={cn(
                "shrink-0 rounded-xl border px-4 py-2 text-left transition-colors",
                item.id === courtId
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:border-primary/40",
              )}
            >
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="block text-xs opacity-80">{item.unitCount} sân</span>
            </button>
          ))}
        </DragScrollRow>
      )}

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {LEGEND.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span aria-hidden className={cn("size-3.5 rounded-sm", item.box)} />
            {item.label}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          disabled={date <= today}
          onClick={() => {
            setDate(addDays(date, -1));
            reset();
          }}
          className="inline-flex items-center gap-1 rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft aria-hidden className="size-4" />
          Trước
        </button>
        <span className="min-w-36 text-center text-sm font-semibold">{formatDay(date)}</span>
        <button
          type="button"
          onClick={() => {
            setDate(addDays(date, 1));
            reset();
          }}
          className="inline-flex items-center gap-1 rounded-full border px-4 py-1.5 text-sm font-medium hover:bg-muted"
        >
          Sau
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border">
        <DragScrollRow label="Lịch giờ" className="gap-0" scrollTo={scrollTo}>
          {failed ? (
            <p role="alert" className="p-6 text-sm text-destructive">
              {failed}
            </p>
          ) : loading ? (
            <div aria-hidden className="h-32 animate-pulse bg-muted" />
          ) : units.length === 0 || hours.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              Chi nhánh chưa có lịch giờ cho ngày này.
            </p>
          ) : (
            <div
              style={{ width: `${(maxEnd - minStart) * PX_PER_MINUTE + 96}px` }}
              className="shrink-0"
            >
              <div className="flex border-b bg-muted/50 text-xs text-muted-foreground">
                <div className="sticky left-0 z-10 w-24 shrink-0 bg-muted/50 px-3 py-2" />
                <div className="relative h-8 flex-1">
                  {hours.map((hour) => (
                    <span
                      key={hour}
                      className="absolute top-2"
                      style={{ left: `${Math.max(0, hour - minStart) * PX_PER_MINUTE}px` }}
                    >
                      {formatMinute(hour)}
                    </span>
                  ))}
                </div>
              </div>
              {units.map((unit) => (
                <div key={unit.id} className="flex border-b last:border-0">
                  <div className="sticky left-0 z-10 w-24 shrink-0 bg-card px-3 py-3 text-sm font-medium">
                    {unit.name}
                  </div>
                  <div className="relative h-12 flex-1">
                    {unit.cells.map((cell) => {
                      const id = key(unit.id, cell.start, cell.end);
                      const free = cell.state === "free";
                      const on = selected.has(id);
                      const waitable = cell.state === "booked" && Boolean(customer);
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={!free && !waitable}
                          aria-pressed={free ? on : undefined}
                          aria-label={`${unit.name} ${formatMinute(cell.start)} đến ${formatMinute(cell.end)}${free ? "" : waitable ? ", đã đặt, bấm để báo khi có chỗ trống" : ", không đặt được"}`}
                          title={
                            waitable
                              ? "Đã đặt. Bấm để báo khi có chỗ trống"
                              : cell.price !== null
                                ? (cell.discount ?? 0) > 0
                                  ? `${money(cell.price - (cell.discount ?? 0))} (giá gốc ${money(cell.price)})`
                                  : money(cell.price)
                                : undefined
                          }
                          onClick={() => (free ? toggle(id) : void wait(unit.id, cell.timeSlotId))}
                          className={cn(
                            "absolute top-1.5 flex h-9 items-center justify-center rounded-md border text-[11px] transition-colors",
                            on && "border-green-600 bg-green-500 text-white",
                            !on && free && "bg-card hover:border-primary hover:bg-primary/5",
                            !on && free && (cell.discount ?? 0) > 0 && DISCOUNT_BORDER,
                            cell.state === "booked" && "border-orange-500 bg-orange-500",
                            cell.state === "held" && "border-orange-300 bg-orange-300",
                            cell.state === "blocked" && "border-transparent bg-muted-foreground/40",
                            cell.state === "past" && "border-transparent bg-muted",
                          )}
                          style={{
                            left: `${(cell.start - minStart) * PX_PER_MINUTE + 1}px`,
                            width: `${(cell.end - cell.start) * PX_PER_MINUTE - 2}px`,
                          }}
                        >
                          {free && cell.price !== null && (
                            <span className="flex flex-col items-center leading-none">
                              <span className="font-semibold tabular-nums">
                                {shortMoney(Math.max(0, cell.price - (cell.discount ?? 0)))}
                              </span>
                              {(cell.discount ?? 0) > 0 && (
                                <span
                                  className={cn(
                                    "mt-0.5 text-[9px] line-through",
                                    on ? "text-white/80" : "text-muted-foreground",
                                  )}
                                >
                                  {shortMoney(cell.price)}
                                </span>
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </DragScrollRow>
      </div>

      {!loading && cells.length > 0 && !cells.some((cell) => cell.state === "free") && (
        <div role="status" className="mt-3 rounded-xl border bg-muted/40 p-3 text-sm">
          <p className="font-medium">Ngày {formatDay(date)} đã kín giờ ở sân này.</p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-4"
              onClick={() => {
                setDate(addDays(date, 1));
                reset();
              }}
            >
              Xem ngày hôm sau
            </button>
            <Link
              prefetch={false}
              href={`${routes.map}?date=${date}&timeFrom=${formatMinute(minStart)}&timeTo=${formatMinute(maxEnd)}`}
              className="font-medium text-foreground underline underline-offset-4"
            >
              Tìm sân khác còn trống ngày này
            </Link>
          </p>
        </div>
      )}

      {waitNotice && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {waitNotice}
        </p>
      )}

      <div className="mt-4 overflow-hidden rounded-2xl border">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            {chosen.length === 0
              ? "Bấm vào ô trống để chọn giờ"
              : `Chi tiết đặt sân (${chosen.length}): ${chosen
                  .map(
                    (cell) =>
                      `${cell.unitName} ${formatMinute(cell.start)}-${formatMinute(cell.end)}`,
                  )
                  .join(", ")}`}
          </span>
          {chosen.length > 0 && (
            <button type="button" onClick={reset} className="text-xs underline">
              Bỏ chọn
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">
          <span>Tổng giờ: {totalMinutes / 60}h</span>
          <span>Tổng tiền: {money(totalMoney)}</span>
        </div>
        {chosen.length > 0 ? (
          <Link
            href={next}
            className="block bg-amber-500 py-3 text-center text-sm font-bold tracking-wide text-white uppercase hover:bg-amber-600"
          >
            Tiếp theo
          </Link>
        ) : (
          <span
            aria-disabled
            className="block bg-muted py-3 text-center text-sm font-bold tracking-wide text-muted-foreground uppercase"
          >
            Tiếp theo
          </span>
        )}
      </div>
    </section>
  );
}
