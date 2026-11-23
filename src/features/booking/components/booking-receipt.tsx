import Image from "next/image";
import Link from "next/link";
import {
  type BookingOrder,
  type BookingPhase,
  PHASE_LABELS,
} from "@/features/booking/booking-order";
import { StarIcon } from "@/features/search/components/star-icon";
import { formatRating, formatVnd } from "@/features/search/listing";
import { cn } from "@/lib/utils";

const PHASE_STYLES: Record<BookingPhase, string> = {
  pending: "bg-muted text-foreground",
  expired: "bg-destructive/10 text-destructive",
  upcoming: "bg-primary text-primary-foreground",
  ongoing: "bg-primary text-primary-foreground",
  past: "bg-muted text-foreground",
};

/** Nhãn trạng thái của đơn (chờ thanh toán, đã xác nhận, đang ở, đã hoàn thành, đã huỷ) */
export function BookingStatusBadge({
  phase,
  className,
}: {
  phase: BookingPhase;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold",
        PHASE_STYLES[phase],
        className,
      )}
    >
      {PHASE_LABELS[phase]}
    </span>
  );
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("flex justify-between gap-4", className)}>
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}

/**
 * Thẻ tóm tắt đơn (giống thẻ tóm tắt ở trang xác nhận đặt phòng): phòng, mã đơn và trạng thái,
 * thời gian, khách, dịch vụ thêm, chi tiết giá.
 */
export function BookingReceipt({ order, phase }: { order: BookingOrder; phase: BookingPhase }) {
  const { room, price } = order;
  return (
    <div className="rounded-3xl border p-6">
      <div className="flex items-center gap-4">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-muted">
          {room.photo && (
            <Image src={room.photo} alt="" fill unoptimized sizes="6rem" className="object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <Link href={room.href} className="text-lg leading-snug font-semibold hover:underline">
            Phòng {room.name} · {room.listingName}
          </Link>
          <p className="mt-1 flex items-center gap-1 text-xs">
            <StarIcon className="size-3" />
            {formatRating(room.rating)} ({room.reviewCount.toLocaleString("vi-VN")}) · {room.area}
          </p>
        </div>
      </div>

      <div className="mt-6 divide-y border-t text-sm [&>div]:py-5 [&>div:last-child]:pb-0">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Mã đặt phòng</p>
            <p className="mt-1 font-mono text-base tracking-wide">{order.id}</p>
          </div>
          <BookingStatusBadge phase={phase} />
        </div>
        <div>
          <p className="font-semibold">Thời gian</p>
          <ul className="mt-1 space-y-1">
            {order.slots.map((slot) => (
              <li key={`${slot.date}-${slot.time}`} className="flex justify-between gap-4">
                <span>
                  <span className="font-medium">{slot.date}</span> · {slot.time}
                </span>
                <span className="text-muted-foreground tabular-nums">{formatVnd(slot.price)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold">Khách</p>
          <p className="mt-1 text-muted-foreground">{order.guests} khách</p>
        </div>
        {order.services.length > 0 && (
          <div>
            <p className="font-semibold">Dịch vụ thêm</p>
            <ul className="mt-1 space-y-1">
              {order.services.map((service) => (
                <li key={service.name} className="flex justify-between gap-4">
                  <span>
                    {service.name} × {service.count}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatVnd(service.total)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <p className="mb-3 font-semibold">Chi tiết giá</p>
          <dl className="space-y-3">
            <Row
              label={`Giá cơ bản (${order.slots.length} khung giờ)`}
              value={formatVnd(price.base)}
            />
            {price.discount > 0 && (
              <Row
                label={`Giảm ${price.discountPercent}% khi đặt ${order.slots.length} khung giờ`}
                value={`−${formatVnd(price.discount)}`}
                className="text-primary"
              />
            )}
            {price.services > 0 && <Row label="Dịch vụ thêm" value={formatVnd(price.services)} />}
            <Row
              label="Tổng (VND)"
              value={formatVnd(price.total)}
              className="border-t pt-4 font-semibold"
            />
          </dl>
        </div>
      </div>
    </div>
  );
}
