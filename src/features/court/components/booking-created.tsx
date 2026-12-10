"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadBookingStatus } from "@/features/court/actions";
import { TransferPanel } from "@/features/court/components/transfer-panel";
import type { CreatedBooking, PaymentStatus } from "@/services/backend/court-booking-public";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

const STATUS_TEXT: Record<PaymentStatus["status"], string> = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Hoàn thành",
  cancelled: "Đã huỷ (hết hạn giữ chỗ hoặc bị huỷ)",
  no_show: "Vắng mặt",
};

/** Màn hình sau khi tạo đơn: mã đơn, số tiền, hạn thanh toán; tự hỏi lại trạng thái mỗi 10 giây khi đơn còn chờ */
export function BookingCreated({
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
      {current.status === "pending" && <TransferPanel code={current.code} phone={phone} autoPay />}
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
