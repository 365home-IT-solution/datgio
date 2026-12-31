import { formatDay, formatMinute, todayVietnam } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { CheckButton } from "@/features/partner/portal/check-button";
import type { PortalBooking } from "@/services/backend/partner-portal";

const STATUS: Record<PortalBooking["status"], string> = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Đã trả sân",
  cancelled: "Đã huỷ",
};

/** Danh sách đơn cho chủ sân: khách, khung giờ, tiền, trạng thái và nút nhận, trả sân */
export function PortalBookingList({
  bookings,
  empty,
}: {
  bookings: PortalBooking[];
  empty: string;
}) {
  if (bookings.length === 0) {
    return <p className="rounded-2xl border p-6 text-muted-foreground">{empty}</p>;
  }
  const today = todayVietnam();
  return (
    <ul className="divide-y rounded-2xl border bg-card">
      {bookings.map((booking) => (
        <li key={booking.id} className="flex flex-wrap justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="font-medium">
              {booking.buyerName} ·{" "}
              <a href={`tel:${booking.buyerPhone}`} className="underline">
                {booking.buyerPhone}
              </a>
            </p>
            <p className="text-sm text-muted-foreground">
              {booking.courtName} · mã {booking.code}
            </p>
            <ul className="mt-1 text-sm">
              {booking.slots.map((slot, index) => (
                <li key={index}>
                  {slot.unitName}: {formatDay(slot.date)}, {formatMinute(slot.startMinute)} -{" "}
                  {formatMinute(slot.endMinute)}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm sm:w-auto sm:flex-col sm:items-end sm:gap-1">
            <span className="font-medium">
              {booking.noShow ? "Vắng mặt" : STATUS[booking.status]}
            </span>
            <span className="text-muted-foreground">
              {formatMoney(booking.paidAmount)} / {formatMoney(booking.totalAmount)}
            </span>
            {booking.refundedAmount > 0 && (
              <span className="text-muted-foreground">
                Đã hoàn {formatMoney(booking.refundedAmount)}
              </span>
            )}
            {booking.refundPendingAmount > 0 && (
              <span className="text-muted-foreground">
                Chờ hoàn {formatMoney(booking.refundPendingAmount)}
              </span>
            )}
            {booking.status === "confirmed" &&
              !booking.noShow &&
              (booking.checkedInAt || booking.slots.some((slot) => slot.date === today)) && (
                <CheckButton id={booking.id} step={booking.checkedInAt ? "out" : "in"} />
              )}
          </div>
        </li>
      ))}
    </ul>
  );
}
