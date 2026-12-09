"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  DoorClosed,
  DoorOpen,
  House,
  KeyRound,
  Luggage,
  type LucideIcon,
  Printer,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  type BookingOrder,
  bookingPhase,
  holdDeadline,
  HOLD_MINUTES,
  PHASE_LABELS,
} from "@/features/booking/booking-order";
import { useBookingOrder } from "@/features/booking/booking-order-store";
import { formatDay, formatTime } from "@/features/booking/booking-time";
import {
  BookingNotFound,
  BookingPageSkeleton,
} from "@/features/booking/components/booking-page-shell";
import { formatVnd } from "@/features/search/listing";
import { useNowSeconds } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

// Leaflet cần `window` → chỉ tải trên trình duyệt
const RoomMap = dynamic(
  () => import("@/features/room/components/room-map").then((module) => module.RoomMap),
  { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted" /> },
);

/** Thẻ kiểu Airbnb 2025: nền trắng, bo 24px, bóng rất nhẹ */
const CARD =
  "rounded-3xl bg-background shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_2px_6px_rgb(0_0_0/0.04),0_6px_20px_rgb(0_0_0/0.1)]";
const SECTION_TITLE = "text-[22px] leading-tight font-semibold";
const BUTTON = "h-10 shrink-0 rounded-xl px-4";

const CHECK_IN_STEPS = [
  "Có mặt trong khung giờ đã đặt; địa chỉ chính xác gửi kèm mã mở cửa.",
  "Nhập mã trên khoá cửa phòng, không cần gặp chủ nhà hay lễ tân.",
  "Dịch vụ thêm (nếu có) đã được chuẩn bị sẵn trong phòng.",
  "Đóng cửa khi rời đi, mã tự hết hạn khi kết thúc khung giờ.",
];

type ItineraryEvent = { at: number; icon: LucideIcon; title: string; text: string };

/** Lịch trình của đơn: nhận mã mở cửa, nhận phòng và trả phòng từng khung giờ */
function itinerary(order: BookingOrder, withCode: boolean): ItineraryEvent[] {
  const events: ItineraryEvent[] = [];
  order.slots.forEach((slot, index) => {
    if (withCode && index === 0) {
      events.push({
        at: slot.startAt - 30 * 60_000,
        icon: KeyRound,
        title: "Nhận mã mở cửa",
        text: `Gửi qua SMS tới ${order.contact.phone}`,
      });
    }
    events.push({
      at: slot.startAt,
      icon: DoorOpen,
      title: `Nhận phòng lúc ${formatTime(slot.startAt)}`,
      text: `Phòng ${order.room.name} · khung ${slot.time}`,
    });
    events.push({
      at: slot.endAt,
      icon: DoorClosed,
      title: `Trả phòng trước ${formatTime(slot.endAt)}`,
      text: "Mã mở cửa tự hết hạn khi kết thúc khung giờ",
    });
  });
  return events.sort((a, b) => a.at - b.at);
}

/** Gom sự kiện theo ngày (giờ máy người xem) */
function groupByDay(events: ItineraryEvent[]): { day: Date; events: ItineraryEvent[] }[] {
  const groups: { day: Date; events: ItineraryEvent[] }[] = [];
  for (const event of events) {
    const date = new Date(event.at);
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const last = groups.at(-1);
    if (last && last.day.getTime() === day.getTime()) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
}

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/**
 * Chi tiết đơn theo lịch trình chuyến đi bản 2025 của Airbnb: thẻ chính (ảnh trong thẻ, tên, thời
 * gian, khu vực + nút "Chỉ đường"), dòng thời gian theo ngày (vòng tròn ngày + thẻ sự kiện), rồi chi
 * tiết đặt phòng và thanh toán. Máy tính: bản đồ dính bên phải; điện thoại: bản đồ ở cuối.
 * Cũng là trang khách tới sau khi thanh toán.
 */
export function BookingDetail({ bookingId }: { bookingId: string }) {
  const order = useBookingOrder(bookingId);
  const now = useNowSeconds();

  if (order === undefined || now === null) return <BookingPageSkeleton />;
  if (order === null) return <BookingNotFound id={bookingId} />;

  const phase = bookingPhase(order, now);
  const active = phase === "upcoming" || phase === "ongoing";
  const first = order.slots[0];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${order.room.position.join(",")}`;
  const today = new Date(now);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const days = phase === "expired" ? [] : groupByDay(itinerary(order, phase !== "past"));

  return (
    <div
      data-compact-header
      data-header-line
      className="lg:grid lg:grid-cols-[minmax(0,600px)_1fr]"
    >
      <div className="px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-full bg-muted hover:bg-muted/70"
          >
            <Link href={routes.bookingLookup} aria-label="Về danh sách chuyến đi">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-[26px] leading-tight font-semibold">Chuyến đi</h1>
            <p className="truncate text-sm font-medium">{order.room.area}</p>
          </div>
        </div>

        {/* Thẻ chính */}
        <article className={cn(CARD, "mt-6 p-3")}>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-muted sm:aspect-[16/10]">
            {order.room.photo && (
              <Image
                src={order.room.photo}
                alt=""
                fill
                unoptimized
                priority
                sizes="(min-width: 1024px) 560px, 100vw"
                className="object-cover"
              />
            )}
            <span
              className={cn(
                "absolute top-3 left-3 rounded-full bg-background px-2.5 py-1 text-xs font-semibold shadow-sm",
                phase === "expired" && "text-destructive",
              )}
            >
              {PHASE_LABELS[phase]}
            </span>
          </div>
          <div className="px-3 pt-4 pb-2">
            <h2 className="text-[26px] leading-tight font-semibold">{order.room.listingName}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDay(first.startAt)} · Phòng {order.room.name} · {order.guests} khách
            </p>
            <div className="mt-4 flex items-center justify-between gap-4 border-t pt-4">
              {phase === "pending" && (
                <>
                  <p className="min-w-0 text-sm">
                    Phòng được giữ đến <strong>{formatTime(holdDeadline(order))}</strong>, thanh
                    toán để xác nhận.
                  </p>
                  <Button asChild className={BUTTON}>
                    <Link href={routes.bookingPayment(order.id)}>Thanh toán</Link>
                  </Button>
                </>
              )}
              {phase === "expired" && (
                <>
                  <p className="min-w-0 text-sm text-muted-foreground">
                    Đơn quá {HOLD_MINUTES} phút giữ phòng mà chưa thanh toán nên đã tự huỷ.
                  </p>
                  <Button asChild className={BUTTON}>
                    <Link href={order.room.href}>Đặt lại</Link>
                  </Button>
                </>
              )}
              {phase !== "pending" && phase !== "expired" && (
                <>
                  <p className="min-w-0 text-sm text-muted-foreground">
                    {order.room.area}
                    <br />
                    Địa chỉ chính xác gửi kèm mã mở cửa
                  </p>
                  <Button
                    asChild
                    variant="secondary"
                    className={cn(BUTTON, "bg-muted hover:bg-muted/70")}
                  >
                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                      Chỉ đường
                    </a>
                  </Button>
                </>
              )}
            </div>
          </div>
        </article>

        {/* Lịch trình theo ngày */}
        {days.length > 0 && (
          <ol aria-label="Lịch trình" className="mt-6">
            {days.map(({ day, events }, index) => {
              const isToday = day.getTime() === todayStart;
              return (
                <li key={day.getTime()} className="relative grid grid-cols-[2.5rem_1fr] gap-3">
                  {index < days.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute top-14 bottom-0 left-5 w-px -translate-x-1/2 bg-border"
                    />
                  )}
                  <div className="flex flex-col items-center pt-2 text-xs font-semibold">
                    <span>{WEEKDAYS[day.getDay()]}</span>
                    <span
                      className={cn(
                        "mt-1 flex size-7 items-center justify-center rounded-full text-sm",
                        isToday ? "bg-primary text-primary-foreground" : "bg-muted",
                      )}
                    >
                      {day.getDate()}
                    </span>
                  </div>
                  <ul className="space-y-3 pb-6">
                    {events.map(({ at, icon: Icon, title, text }) => (
                      <li
                        key={`${at}-${title}`}
                        className={cn(CARD, "flex items-center gap-4 rounded-2xl p-3")}
                      >
                        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                          <Icon aria-hidden className="size-6" strokeWidth={1.5} />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{title}</span>
                          <span className="block text-sm text-muted-foreground">{text}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}

        <section aria-labelledby="details-heading" className="mt-6">
          <h2 id="details-heading" className={SECTION_TITLE}>
            Chi tiết đặt phòng
          </h2>
          <dl className="mt-2 text-sm">
            <Field label="Người đặt">
              {order.contact.name} · {order.contact.phone}
            </Field>
            <Field
              label="Mã đặt phòng"
              action={<CopyButton value={order.id} label="mã đặt phòng" />}
            >
              <span className="font-mono">{order.id}</span>
            </Field>
            {active && (
              <Field label="Chính sách huỷ">
                Huỷ trước giờ nhận phòng được hoàn từ 70% tiền phòng (trừ 10% phí xử lý). Liên hệ
                datgio.vn kèm mã đơn để huỷ hoặc đổi giờ.
              </Field>
            )}
          </dl>
          <div className="border-b text-sm">
            {active && (
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-4 py-4 outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
                  <BookOpen aria-hidden className="size-5 shrink-0" strokeWidth={1.5} />
                  <span className="flex-1">Hướng dẫn tự nhận phòng</span>
                  <ChevronDown
                    aria-hidden
                    className="size-4 shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <ol className="list-decimal space-y-2 pb-4 pl-14 text-muted-foreground">
                  {CHECK_IN_STEPS.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </details>
            )}
            <LinkRow icon={House} label="Xem lại phòng" href={order.room.href} />
            <LinkRow icon={Printer} label="In chi tiết đặt phòng" onClick={() => window.print()} />
            <LinkRow icon={Luggage} label="Tất cả chuyến đi" href={routes.bookingLookup} />
          </div>
        </section>

        <section aria-labelledby="payment-heading" className="mt-10">
          <h2 id="payment-heading" className={SECTION_TITLE}>
            Thông tin thanh toán
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            {order.slots.map((slot) => (
              <PriceRow
                key={slot.startAt}
                label={`${slot.date} · ${slot.time}`}
                value={formatVnd(slot.price)}
              />
            ))}
            {order.services.map((service) => (
              <PriceRow
                key={service.name}
                label={`${service.name} × ${service.count}`}
                value={formatVnd(service.total)}
              />
            ))}
            {order.price.discount > 0 && (
              <PriceRow
                label={`Giảm ${order.price.discountPercent}% khi đặt ${order.slots.length} khung giờ`}
                value={`−${formatVnd(order.price.discount)}`}
              />
            )}
            <PriceRow
              label="Tổng (VND)"
              value={formatVnd(order.price.total)}
              className="border-t pt-4 text-base font-semibold"
            />
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">
            {order.paidAt
              ? `Đã thanh toán lúc ${formatTime(order.paidAt)}, ${formatDay(order.paidAt)}.`
              : "Chưa thanh toán."}
          </p>
        </section>

        {phase !== "expired" && (
          <section aria-labelledby="map-heading" className="mt-10 lg:hidden">
            <h2 id="map-heading" className={SECTION_TITLE}>
              Nơi bạn sẽ ở
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{order.room.area}</p>
            <div className="mt-4 h-72 overflow-hidden rounded-2xl">
              <RoomMap position={order.room.position} label={order.room.listingName} />
            </div>
          </section>
        )}

        <p className="mt-10 text-xs text-muted-foreground">
          Dữ liệu mẫu (chỉ khi chạy dev): đơn chưa được gửi tới hệ thống đặt phòng.
        </p>
      </div>

      {/* Máy tính: bản đồ dính bên phải, cao hết màn hình dưới header */}
      <div className="hidden lg:block">
        <div className="sticky top-20 h-[calc(100dvh-5rem)]">
          <RoomMap position={order.room.position} label={order.room.listingName} />
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-4">
      <div className="min-w-0">
        <dt className="font-semibold">{label}</dt>
        <dd className="mt-0.5 text-muted-foreground">{children}</dd>
      </div>
      {action}
    </div>
  );
}

/** Dòng hành động: biểu tượng + chữ + mũi tên */
function LinkRow({
  icon: Icon,
  label,
  href,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  href?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.5} />
      <span className="flex-1 text-left">{label}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0" />
    </>
  );
  const className = "flex w-full items-center gap-4 py-4 text-sm hover:underline";
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <Button
      type="button"
      variant="ghost"
      onClick={onClick}
      className={cn(
        className,
        "h-auto justify-start rounded-none px-0 font-normal hover:bg-transparent",
      )}
    >
      {content}
    </Button>
  );
}

function PriceRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
