import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ListingThumb } from "@/features/partner/dashboard/listing-thumb";
import { formatDate, formatPrice } from "@/features/partner/listing-draft";
import {
  BOOKING_STATUS_LABELS,
  parseDate,
  type Booking,
  type Listing,
} from "@/features/partner/partner-data";

/** Mô tả thời gian ở: theo khung giờ "13/11/2026 · Qua đêm 21:00–09:00", theo ngày "13/11 – 15/11 · 2 đêm". */
function stayText(booking: Booking, listing: Listing | undefined): string {
  if (booking.slotId) {
    const slot = listing?.timeSlots.find((item) => item.id === booking.slotId);
    return `${formatDate(booking.checkIn)} · ${slot ? `${slot.name} ${slot.start}–${slot.end}` : "Khung giờ đã xoá"}`;
  }
  const nights = Math.round(
    (parseDate(booking.checkOut).getTime() - parseDate(booking.checkIn).getTime()) / 86_400_000,
  );
  return `${formatDate(booking.checkIn)} – ${formatDate(booking.checkOut)} · ${nights} đêm`;
}

/** Một lượt đặt trong trang Hôm nay. */
export function BookingCard({
  booking,
  listing,
}: {
  booking: Booking;
  listing: Listing | undefined;
}) {
  return (
    <article className="flex gap-4 rounded-2xl border p-4">
      {listing && <ListingThumb listing={listing} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">{booking.guestName}</h3>
          <Badge variant={booking.status === "confirmed" ? "default" : "secondary"}>
            {BOOKING_STATUS_LABELS[booking.status]}
          </Badge>
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {listing?.title || "Bài đăng đã xoá"}
        </p>
        <p className="text-sm">{stayText(booking, listing)}</p>
        <p className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users aria-hidden className="size-4" />
            {booking.guests} khách
          </span>
          <span className="font-medium text-foreground">{formatPrice(booking.total)}</span>
        </p>
      </div>
    </article>
  );
}
