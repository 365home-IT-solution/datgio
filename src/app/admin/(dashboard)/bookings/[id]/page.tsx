import { ChevronLeft, IdCard, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { bookingStage } from "@/features/admin/booking-stage";
import { BookingEditor } from "@/features/admin/components/booking-editor";
import { CancelOrderButton } from "@/features/admin/components/cancel-order-button";
import { StatusPill } from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Chỉnh sửa booking" };

const CARD = "rounded-3xl bg-background p-5";

const PAYMENT_KIND: Record<string, string> = { deposit: "Đặt cọc", full: "Thanh toán đủ" };
const PAYMENT_STATE: Record<string, string> = {
  pending: "Đang xử lý",
  paid: "Đã thanh toán",
  failed: "Thất bại",
  expired: "Hết hạn",
};

/**
 * Chỉnh sửa đơn đặt phòng, bố cục theo trang sửa booking cũ của 365home: bên trái là form (khách,
 * trạng thái, phòng và giờ ở, thanh toán), bên phải là tổng thanh toán, mã cổng, dòng thời gian.
 */
export default async function BookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const { id } = await params;
  const [order, rooms] = await loadAdmin((api, token) =>
    Promise.all([api.order(token, id), api.rooms(token, { status: "active", limit: 100 })]),
  );
  const status = bookingStage({
    cancelled: order.cancelled,
    stage: order.stage,
    payment: order.paymentStatus,
  });
  const title = order.orderCode ?? `#${order.id}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            prefetch={false}
            href={routes.adminBookings}
            aria-label="Về danh sách đặt phòng"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">Chỉnh sửa booking {title}</h1>
            <p className="truncate text-sm text-muted-foreground">
              {order.branch?.name ?? "Chưa có chi nhánh"} · tạo {formatDateTime(order.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <CancelOrderButton orderId={order.id} disabled={order.cancelled} />
        </div>
      </section>

      <div className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem]">
        <BookingEditor
          order={order}
          rooms={rooms.items.map((room) => ({
            id: room.id,
            name: room.name,
            branch: room.branch?.name ?? null,
          }))}
        />

        <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
          <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
            <p className="text-xs tracking-wide uppercase opacity-80">Tổng thanh toán</p>
            <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
              {formatMoney(order.total)}
            </p>
            <p className="mt-3 text-sm opacity-80">
              {order.items.length} phòng · {order.guestCount ?? 1} khách
            </p>
          </section>

          <section className={CARD} aria-labelledby="gate-heading">
            <h2 id="gate-heading" className="flex items-center gap-2 text-base font-semibold">
              <KeyRound aria-hidden className="size-4" />
              Mã cổng
            </h2>
            {order.accessCode ? (
              <div className="mt-3 rounded-2xl bg-muted p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-2xl font-medium tabular-nums">
                    {order.accessCode.code}#
                  </span>
                  <StatusPill tone={order.accessCode.status === "active" ? "good" : "neutral"}>
                    {order.accessCode.status === "active" ? "Hoạt động" : order.accessCode.status}
                  </StatusPill>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Hiệu lực từ</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {formatDateTime(order.accessCode.validFrom)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Hết hạn</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {formatDateTime(order.accessCode.validUntil)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Đơn này chưa có mã cổng.</p>
            )}
          </section>

          {order.services.length > 0 && (
            <section className={CARD} aria-labelledby="services-heading">
              <h2 id="services-heading" className="text-base font-semibold">
                Dịch vụ thêm
              </h2>
              <ul className="mt-3 flex flex-col divide-y">
                {order.services.map((service) => (
                  <li key={service.name} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{service.name}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {formatMoney(service.price)} × {service.quantity}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {formatMoney(service.subtotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={CARD} aria-labelledby="cccd-heading">
            <h2 id="cccd-heading" className="flex items-center gap-2 text-base font-semibold">
              <IdCard aria-hidden className="size-4" />
              CCCD khách
            </h2>
            {order.cccd.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Đơn này chưa có ảnh CCCD.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {order.cccd.flatMap((guest) =>
                  (
                    [
                      ["Mặt trước", guest.front],
                      ["Mặt sau", guest.back],
                    ] as const
                  ).flatMap(([side, path]) =>
                    path
                      ? [
                          <li key={`${guest.guestIndex}-${side}`}>
                            <a
                              href={`/api/admin/cccd?path=${encodeURIComponent(path)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3 text-sm hover:bg-accent"
                            >
                              <span>
                                Khách #{guest.guestIndex} · {side}
                              </span>
                              <span className="text-xs text-muted-foreground">Xem ảnh</span>
                            </a>
                          </li>,
                        ]
                      : [],
                  ),
                )}
              </ul>
            )}
          </section>

          <section className={CARD} aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="text-base font-semibold">
              Dòng thời gian
            </h2>
            <ol className="mt-3 flex flex-col divide-y">
              {order.timeline.map((event) => (
                <li key={`${event.label}-${event.at}`} className="flex items-start gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{event.label}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(event.at)}
                    </span>
                  </span>
                  {event.amount !== null && (
                    <span className="shrink-0 text-sm tabular-nums">
                      {formatMoney(event.amount)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>

          {order.payments.length > 0 && (
            <section className={CARD} aria-labelledby="payments-heading">
              <h2 id="payments-heading" className="text-base font-semibold">
                Giao dịch
              </h2>
              <ul className="mt-3 flex flex-col divide-y">
                {order.payments.map((payment) => (
                  <li
                    key={`${payment.kind}-${payment.paidAt}`}
                    className="flex items-center gap-3 py-2.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">
                        {PAYMENT_KIND[payment.kind] ?? payment.kind}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {PAYMENT_STATE[payment.status] ?? payment.status}
                        {payment.method ? ` · ${payment.method}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">
                      {formatMoney(payment.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
