"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/constants/routes";
import { useAccountStore } from "@/features/account/account-store";
import { useCustomer } from "@/features/auth/use-account";
import {
  type BookingOrder,
  type BookingPhase,
  bookingPhase,
  holdDeadline,
  orderStart,
} from "@/features/booking/booking-order";
import { useBookingOrders } from "@/features/booking/booking-order-store";
import { formatDay, formatTime } from "@/features/booking/booking-time";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

/** Thẻ kiểu Airbnb 2025: nền trắng, bo 24px, bóng rất nhẹ */
const CARD =
  "rounded-3xl bg-background shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_2px_6px_rgb(0_0_0/0.04),0_6px_20px_rgb(0_0_0/0.1)]";
const SECTION_TITLE = "text-[22px] leading-tight font-semibold";
const DAY = 86_400_000;

type Entry = { order: BookingOrder; phase: BookingPhase };

/** Nhãn nhỏ trên ảnh: còn bao lâu tới lúc nhận phòng, hoặc việc cần làm */
function pillLabel({ order, phase }: Entry, now: number): string {
  if (phase === "pending") return `Thanh toán trước ${formatTime(holdDeadline(order))}`;
  if (phase === "ongoing") return "Đang ở";
  const start = new Date(orderStart(order));
  const today = new Date(now);
  const days = Math.round(
    (new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      DAY,
  );
  if (days <= 0) return `Hôm nay, ${formatTime(start.getTime())}`;
  if (days === 1) return "Ngày mai";
  return days < 14 ? `Sau ${days} ngày` : `Sau ${Math.round(days / 7)} tuần`;
}

/** "Thứ Ba, 17/11 · 20:30 - 23:20" (+ số khung còn lại) */
function timeLine(order: BookingOrder): string {
  const first = order.slots[0];
  const more = order.slots.length > 1 ? ` · +${order.slots.length - 1} khung giờ` : "";
  return `${formatDay(first.startAt)} · ${first.time}${more}`;
}

/**
 * Danh sách chuyến đi theo tab "Chuyến đi" bản 2025 của Airbnb:
 * - Sắp tới: thẻ lớn có ảnh, tên, thời gian, khu vực và nút "Chỉ đường" (hoặc "Thanh toán").
 * - Chuyến đi trước đây (gồm đơn đã huỷ): thẻ gọn ảnh nhỏ, chia nhóm theo năm có nhãn năm ở giữa.
 */
export function BookingList() {
  const { ready, customer: user } = useCustomer();
  const openAuth = useAccountStore((state) => state.openAuth);
  const orders = useBookingOrders(user?.phone ?? null);
  const now = useNow();

  if (!ready || orders === undefined || now === null) {
    return (
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-[420px] rounded-3xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <EmptyState
        title="Đăng nhập để xem chuyến đi"
        text="Xem lại đơn, mã nhận phòng và trạng thái thanh toán của các đơn bạn đã đặt."
        action={
          <Button type="button" onClick={() => openAuth()} className="h-12 rounded-xl px-6">
            Đăng nhập
          </Button>
        }
      />
    );
  }

  const time = now.getTime();
  const entries: Entry[] = orders.map((order) => ({ order, phase: bookingPhase(order, time) }));
  const upcoming = entries
    .filter(({ phase }) => phase === "pending" || phase === "upcoming" || phase === "ongoing")
    .sort((a, b) => orderStart(a.order) - orderStart(b.order));
  const previous = entries
    .filter(({ phase }) => phase === "past" || phase === "expired")
    .sort((a, b) => orderStart(b.order) - orderStart(a.order));

  return (
    <div className="space-y-12">
      {upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading" className={SECTION_TITLE}>
            Sắp tới
          </h2>
          <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((entry) => (
              <li key={entry.order.id}>
                <UpcomingCard entry={entry} pill={pillLabel(entry, time)} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState
          title="Chưa có chuyến đi nào sắp tới"
          text="Đã đến lúc tìm một chỗ nghỉ thật ưng cho lần tới."
          action={
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-xl border-foreground px-6 text-base font-semibold"
            >
              <Link href={routes.search()}>Bắt đầu tìm kiếm</Link>
            </Button>
          }
        />
      )}

      {previous.length > 0 && <PreviousTrips entries={previous} currentYear={now.getFullYear()} />}
    </div>
  );
}

function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action: React.ReactNode;
}) {
  return (
    <section className={cn(CARD, "max-w-xl p-6")}>
      <h2 className={SECTION_TITLE}>{title}</h2>
      <p className="mt-2 text-muted-foreground">{text}</p>
      <div className="mt-6">{action}</div>
    </section>
  );
}

/** Thẻ chuyến đi sắp tới: ảnh trong thẻ, tên + thời gian, đường kẻ, khu vực + nút hành động */
function UpcomingCard({ entry: { order, phase }, pill }: { entry: Entry; pill: string }) {
  const href = routes.booking(order.id);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${order.room.position.join(",")}`;
  return (
    <article className={cn(CARD, "flex h-full flex-col p-3")}>
      <Link
        href={href}
        className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-muted"
      >
        {order.room.photo && (
          <Image
            src={order.room.photo}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        )}
        <span className="absolute top-3 left-3 rounded-full bg-background px-2.5 py-1 text-xs font-semibold shadow-sm">
          {pill}
        </span>
      </Link>
      <div className="flex flex-1 flex-col px-3 pt-4 pb-2">
        <h3 className="text-[22px] leading-tight font-semibold">
          <Link href={href} className="hover:underline">
            {order.room.listingName}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">{timeLine(order)}</p>
        <div className="mt-4 flex items-center justify-between gap-4 border-t pt-4">
          <p className="min-w-0 text-sm text-muted-foreground">
            Phòng {order.room.name}
            <br />
            {order.room.area}
          </p>
          {phase === "pending" ? (
            <Button asChild className="h-10 shrink-0 rounded-xl px-4">
              <Link href={routes.bookingPayment(order.id)}>Thanh toán</Link>
            </Button>
          ) : (
            <Button
              asChild
              variant="secondary"
              className="h-10 shrink-0 rounded-xl bg-muted px-4 hover:bg-muted/70"
            >
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                Chỉ đường
              </a>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Chuyến đi trước đây: thẻ gọn, nhóm theo năm (năm nay không cần nhãn, như Airbnb) */
function PreviousTrips({ entries, currentYear }: { entries: Entry[]; currentYear: number }) {
  const groups = new Map<number, Entry[]>();
  for (const entry of entries) {
    const year = new Date(orderStart(entry.order)).getFullYear();
    groups.set(year, [...(groups.get(year) ?? []), entry]);
  }
  return (
    <section aria-labelledby="previous-heading">
      <h2 id="previous-heading" className={SECTION_TITLE}>
        Chuyến đi trước đây
      </h2>
      <div className="mt-6 space-y-4">
        {[...groups].map(([year, group]) => (
          <Fragment key={year}>
            {year !== currentYear && (
              <p className="flex flex-col items-center text-sm font-semibold text-muted-foreground">
                <span aria-hidden className="h-3 w-px bg-border" />
                <span className="py-1">{year}</span>
                <span aria-hidden className="h-3 w-px bg-border" />
              </p>
            )}
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.map(({ order, phase }) => (
                <li key={order.id} className="min-w-0">
                  <Link
                    href={routes.booking(order.id)}
                    className={cn(CARD, "flex items-center gap-4 rounded-2xl p-2.5 pr-4")}
                  >
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                      {order.room.photo && (
                        <Image
                          src={order.room.photo}
                          alt=""
                          fill
                          unoptimized
                          sizes="5rem"
                          className="object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{order.room.listingName}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {formatDay(orderStart(order))}
                      </p>
                      {phase === "expired" && (
                        <p className="text-sm text-destructive">Đã huỷ · quá hạn thanh toán</p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Fragment>
        ))}
      </div>
    </section>
  );
}
