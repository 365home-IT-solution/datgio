import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { formatDay, formatMinute } from "@/features/admin/court-booking";
import { TransferPanel } from "@/features/court/components/transfer-panel";
import { BackendError } from "@/services/backend/client";
import { courtBookingApi } from "@/services/backend/court-booking-public";

/** Trang riêng của từng đơn → không index */
export const metadata: Metadata = {
  title: "Thông tin đặt sân",
  robots: { index: false, follow: false },
};

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

const STATUS_TEXT = {
  pending: "Chờ thanh toán",
  confirmed: "Đã xác nhận",
  completed: "Hoàn thành",
  cancelled: "Đã huỷ",
  no_show: "Vắng mặt",
} as const;

async function Content({ params }: Pick<PageProps<"/booking-info/[code]">, "params">) {
  await connection();
  const { code } = await params;
  const order = await courtBookingApi.byCode(code).catch((error: unknown) => {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  });
  if (!order) notFound();

  const due = order.payment.dueBy
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(order.payment.dueBy))
    : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Thông tin đặt sân</h1>
      <section className="mt-6 rounded-2xl border p-5" aria-labelledby="order-summary">
        <h2 id="order-summary" className="sr-only">
          Đơn {order.code}
        </h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Mã đơn</dt>
            <dd className="font-mono font-semibold">{order.code}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Trạng thái</dt>
            <dd className="font-medium">{STATUS_TEXT[order.status]}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Sân</dt>
            <dd className="font-medium">
              <Link href={routes.court(order.court.slug)} className="underline underline-offset-4">
                {order.court.name}
              </Link>
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Người đặt</dt>
            <dd className="font-medium">
              {order.buyer.name} · {order.buyer.phone}
            </dd>
          </div>
        </dl>
        <ul className="mt-4 divide-y rounded-xl border text-sm">
          {order.slots.map((slot) => (
            <li key={slot.id} className="flex justify-between gap-3 px-3 py-2">
              <span>
                {slot.unitName} · {formatDay(slot.date)}
              </span>
              <span className="font-medium tabular-nums">
                {formatMinute(slot.startMinute)} - {formatMinute(slot.endMinute)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Tổng tiền</dt>
            <dd className="font-medium tabular-nums">{money(order.payment.total)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Đã thanh toán</dt>
            <dd className="font-medium tabular-nums">{money(order.payment.paid)}</dd>
          </div>
          {order.status === "pending" && due && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Giữ chỗ đến</dt>
              <dd className="font-medium tabular-nums">{due}</dd>
            </div>
          )}
        </dl>
        {/* Không truyền số điện thoại: thanh toán và biên lai đi qua đường dẫn theo mã đơn */}
        {order.status === "pending" && <TransferPanel code={order.code} phone="" />}
      </section>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button asChild variant="outline" className="rounded-xl">
          <Link href={routes.account}>Tài khoản (huỷ, đổi giờ, nhận sân)</Link>
        </Button>
        <Button asChild variant="outline" className="rounded-xl">
          <Link href={routes.home}>Về trang chủ</Link>
        </Button>
      </div>
    </div>
  );
}

/** Xem đơn công khai theo mã đơn, như `/thong-tin-dat-phong/{code}` của 365sport (không cần đăng nhập) */
export default function BookingInfoPage(props: PageProps<"/booking-info/[code]">) {
  return (
    <Suspense fallback={<div aria-hidden className="mx-auto h-96 max-w-2xl px-4" />}>
      <Content params={props.params} />
    </Suspense>
  );
}
