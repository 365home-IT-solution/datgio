import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  CustomerDeleteButton,
  CustomerFormDialog,
  CustomerStatusButton,
} from "@/features/admin/components/customer-actions";
import { Button } from "@/components/ui/button";
import { CustomerPointsForm, CustomerTierForm } from "@/features/admin/components/customer-loyalty";
import { StatusPill } from "@/features/admin/components/list-ui";
import { COURT_BOOKING_STATUS } from "@/features/admin/court-booking";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Hồ sơ khách hàng" };

const CARD = "rounded-3xl bg-background p-5";

const TIER_REASON = {
  registration: "đăng ký",
  spending_upgrade: "theo chi tiêu",
  manual: "gán tay",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hồ sơ một khách: thông tin, người đi cùng, đơn gần đây; khoá tài khoản và chặn theo sân */
const SKILLS: Record<string, string> = {
  beginner: "Mới chơi",
  intermediate: "Trung bình",
  advanced: "Khá",
  pro: "Chuyên nghiệp",
};
const skillName = (level: string | null) => (level ? (SKILLS[level] ?? level) : "Chưa khai");

export default async function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [customer, tiers, loyalty] = await loadAdmin((api, token) =>
    Promise.all([
      api.customer(token, id),
      api.membershipTiers(token),
      api.customerLoyalty(token, id),
    ]),
  );
  const active = customer.status === "active";

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            prefetch={false}
            href={routes.adminCustomers}
            aria-label="Về danh sách khách hàng"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
          >
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{customer.name ?? "Chưa có tên"}</h1>
            <p className="truncate text-sm text-muted-foreground tabular-nums">
              {formatPhone(customer.phone)} · tham gia {formatDateTime(customer.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <StatusPill tone={active ? "good" : "bad"}>{active ? "Hoạt động" : "Bị khoá"}</StatusPill>
          <CustomerFormDialog
            customer={customer}
            trigger={
              <Button type="button" variant="outline" className="h-10 rounded-full px-5">
                Sửa thông tin
              </Button>
            }
          />
          <CustomerStatusButton id={customer.id} active={active} />
          <CustomerDeleteButton
            id={customer.id}
            name={customer.name ?? formatPhone(customer.phone)}
          />
        </div>
      </section>

      <div className="grid items-start gap-4 @4xl/main:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-4">
          <section className={CARD} aria-labelledby="info-heading">
            <h2 id="info-heading" className="text-base font-semibold">
              Thông tin
            </h2>
            <dl className="mt-3 grid gap-4 sm:grid-cols-3">
              <Info label="Họ tên" value={customer.name ?? "—"} />
              <Info label="Số điện thoại" value={formatPhone(customer.phone)} tabular />
              <Info label="Ngày sinh" value={customer.dateOfBirth ?? "—"} tabular />
              <Info label="Tỉnh, thành" value={customer.province ?? "—"} />
              <Info label="Xác thực SĐT" value={customer.phoneVerified ? "Đã xác thực" : "Chưa"} />
              <Info label="Giấy tờ (CCCD)" value={customer.hasCccd ? "Đã có" : "Chưa có"} />
              <Info label="Hạng thành viên" value={customer.membershipTier ?? "—"} />
              <Info label="Lần không đến sân" value={String(customer.noShowCount)} tabular />
            </dl>
            <h3 className="mt-5 text-sm font-semibold">Hồ sơ người chơi</h3>
            <dl className="mt-3 grid gap-4 sm:grid-cols-3">
              <Info label="Trình độ chung" value={skillName(customer.skillLevel)} />
              {Object.entries(customer.sportLevels).map(([sport, level]) => (
                <Info key={sport} label={sport} value={skillName(level)} />
              ))}
            </dl>
          </section>

          <section className={CARD} aria-labelledby="bookings-heading">
            <h2 id="bookings-heading" className="text-base font-semibold">
              Đơn đặt sân gần đây
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {customer.bookings.length} / {customer.bookingCount} đơn
              </span>
            </h2>
            {customer.bookings.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Khách chưa có đơn nào.</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y">
                {customer.bookings.map((booking) => {
                  const stage = COURT_BOOKING_STATUS[booking.status];
                  return (
                    <li key={booking.id}>
                      <Link
                        prefetch={false}
                        href={routes.adminCourtBooking(booking.id)}
                        className="flex items-center gap-3 py-3 hover:bg-muted/50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{booking.code}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {booking.court} · {formatDateTime(booking.createdAt)}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm tabular-nums">
                          {formatMoney(booking.totalAmount)}
                        </span>
                        <StatusPill tone={stage?.tone ?? "neutral"}>
                          {stage?.label ?? booking.status}
                        </StatusPill>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={CARD} aria-labelledby="companions-heading">
            <h2 id="companions-heading" className="text-base font-semibold">
              Người đi cùng
            </h2>
            {customer.companions.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Khách chưa lưu người đi cùng.</p>
            ) : (
              <ul className="mt-3 flex flex-col divide-y">
                {customer.companions.map((companion) => (
                  <li key={companion.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {companion.name ?? "Chưa có tên"}
                    </span>
                    <StatusPill tone={companion.hasCccd ? "good" : "neutral"}>
                      {companion.hasCccd ? "Đã có CCCD" : "Chưa có CCCD"}
                    </StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-4 @4xl/main:sticky @4xl/main:top-20">
          <section className="rounded-3xl bg-primary p-5 text-primary-foreground">
            <p className="text-xs tracking-wide uppercase opacity-80">Tổng chi tiêu</p>
            <p className="mt-2 text-4xl leading-none font-medium tabular-nums">
              {formatMoney(customer.totalSpending)}
            </p>
            <p className="mt-4 text-sm opacity-90">{customer.bookingCount} đơn đặt sân</p>
          </section>

          <section className={CARD} aria-labelledby="tier-heading">
            <h2 id="tier-heading" className="text-base font-semibold">
              Hạng thành viên
            </h2>
            <div className="mt-3">
              <CustomerTierForm
                key={customer.membershipTierId ?? "none"}
                customerId={customer.id}
                current={customer.membershipTierId}
                tiers={tiers}
              />
            </div>
            {loyalty.tierLogs.length > 0 && (
              <ul className="mt-4 flex flex-col gap-1 text-xs text-muted-foreground">
                {loyalty.tierLogs.slice(0, 5).map((log) => (
                  <li key={log.id}>
                    {formatDateTime(log.createdAt)}: {log.from ?? "Mới"} → {log.to} (
                    {TIER_REASON[log.reason]})
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={CARD} aria-labelledby="points-heading">
            <h2 id="points-heading" className="text-base font-semibold">
              Điểm thưởng
              <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                {loyalty.balance} điểm
              </span>
            </h2>
            <div className="mt-3">
              <CustomerPointsForm key={loyalty.balance} customerId={customer.id} />
            </div>
            {loyalty.transactions.length > 0 && (
              <ul className="mt-4 flex flex-col divide-y text-sm">
                {loyalty.transactions.slice(0, 10).map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">{tx.note ?? tx.type}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(tx.createdAt)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {tx.points > 0 ? `+${tx.points}` : tx.points}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function Info({ label, value, tabular }: { label: string; value: string; tabular?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 text-sm font-medium${tabular ? "tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
