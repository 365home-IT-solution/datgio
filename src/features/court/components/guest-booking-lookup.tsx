"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { TransferPanel } from "@/features/court/components/transfer-panel";
import { cancelGuestBooking, lookupGuestBookings } from "@/features/court/actions";
import { COURT_BOOKING_STATUS, formatDay, formatRange } from "@/features/admin/court-booking";
import { formatMoney } from "@/features/admin/format";
import { useAccountStore } from "@/features/account/account-store";
import type { GuestOrder } from "@/services/backend/court-booking-public";

const PAYMENT_TEXT: Record<GuestOrder["payment"]["state"], string> = {
  unpaid: "Chưa thanh toán",
  partial: "Thanh toán một phần",
  deposit_paid: "Đã đặt cọc",
  paid: "Đã thanh toán",
  cancelled: "Đã huỷ",
};

/**
 * Tra cứu đơn đặt sân của khách vãng lai bằng số điện thoại đã dùng khi đặt (không cần tài khoản). Đơn chờ thanh toán
 * huỷ được tại đây; đơn đã thanh toán phải liên hệ sân để huỷ và hoàn tiền.
 */
export function GuestBookingLookup() {
  const openAuth = useAccountStore((state) => state.openAuth);
  const [phone, setPhone] = useState("");
  const [searched, setSearched] = useState<string | null>(null);
  const [orders, setOrders] = useState<GuestOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const search = (value: string) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await lookupGuestBookings(value);
      if (result.ok) {
        setOrders(result.data);
        setSearched(value);
      } else {
        setOrders(null);
        setError(result.message);
      }
    });
  };

  const cancel = (code: string) => {
    if (!searched || !window.confirm(`Huỷ đơn ${code}?`)) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await cancelGuestBooking(code, searched);
      if (!result.ok) return setError(result.message);
      setNotice(`Đã huỷ đơn ${code}.`);
      const list = await lookupGuestBookings(searched);
      if (list.ok) setOrders(list.data);
    });
  };

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <section aria-labelledby="lookup" className="h-fit rounded-2xl border p-5">
        <h2 id="lookup" className="font-semibold">
          Tra cứu đơn bằng số điện thoại
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Nhập số điện thoại đã dùng khi đặt sân, không cần tài khoản.
        </p>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            search(phone);
          }}
        >
          <FieldGroup>
            <FloatingField
              id="lookup-phone"
              label="Số điện thoại"
              value={phone}
              onChange={setPhone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
            />
          </FieldGroup>
          <FieldErrors errors={[error]} />
          <Button
            type="submit"
            disabled={pending || !phone.trim()}
            className="h-12 w-full rounded-xl"
          >
            {pending ? "Đang tra cứu..." : "Tra cứu"}
          </Button>
        </form>
        <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
          Có tài khoản?{" "}
          <button
            type="button"
            onClick={() => openAuth()}
            className="font-semibold text-foreground underline"
          >
            Đăng nhập
          </button>{" "}
          để xem mọi đơn của bạn.
        </p>
      </section>

      <section aria-labelledby="orders" aria-live="polite">
        <h2 id="orders" className="text-xl font-semibold">
          Đơn đặt sân
        </h2>
        {notice && <p className="mt-3 rounded-xl bg-muted p-3 text-sm">{notice}</p>}
        {orders === null ? (
          <p className="mt-4 text-muted-foreground">Nhập số điện thoại để xem đơn của bạn.</p>
        ) : orders.length === 0 ? (
          <div className="mt-4">
            <p className="text-muted-foreground">Không có đơn nào với số điện thoại này.</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl">
              <Link href={routes.sports}>Tìm sân</Link>
            </Button>
          </div>
        ) : (
          <ul className="mt-4 divide-y rounded-2xl border">
            {orders.map((order) => (
              <li key={order.code} className="px-5 py-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={routes.court(order.court.slug)}
                      className="font-medium hover:underline"
                    >
                      {order.court.name}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">Mã đơn {order.code}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="font-medium">{COURT_BOOKING_STATUS[order.status].label}</p>
                    <p className="mt-1 text-muted-foreground">
                      {PAYMENT_TEXT[order.payment.state]} · {formatMoney(order.payment.total)}
                    </p>
                  </div>
                </div>
                <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                  {order.slots.map((slot) => (
                    <li key={slot.id}>
                      {slot.unitName} · {formatDay(slot.date)} ·{" "}
                      {formatRange(slot.startMinute, slot.endMinute)}
                    </li>
                  ))}
                </ul>
                {order.status === "pending" && (
                  <>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        aria-expanded={paying === order.code}
                        onClick={() => setPaying(paying === order.code ? null : order.code)}
                        className="rounded-lg"
                      >
                        {paying === order.code ? "Ẩn thanh toán" : "Thanh toán"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() => cancel(order.code)}
                        className="rounded-lg"
                      >
                        Huỷ đơn
                      </Button>
                    </div>
                    {paying === order.code && searched && (
                      <TransferPanel code={order.code} phone={searched} />
                    )}
                  </>
                )}
                {order.status === "confirmed" && order.payment.paid > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Đơn đã thanh toán: để huỷ hoặc hoàn tiền, vui lòng{" "}
                    <Link href={routes.contact} className="underline">
                      liên hệ sân
                    </Link>
                    .
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
