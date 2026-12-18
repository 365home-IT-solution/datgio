import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  ChevronRight,
  CircleCheck,
  EyeOff,
  LogIn,
  LogOut,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { Button } from "@/components/ui/button";
import { loadAdmin, loadAdminOptional } from "@/features/admin/admin-api";
import { demoRevenue, demoToday } from "@/features/admin/demo-data";
import { bookingStage } from "@/features/admin/booking-stage";
import {
  SortableSections,
  type SortableSection,
} from "@/features/admin/components/sortable-sections";
import { bucketLabel, parseRange, rangeCaption } from "@/features/admin/revenue-range";
import { RangeToggle } from "@/features/admin/components/range-toggle";
import { formatAgo, formatClock, formatMoney } from "@/features/admin/format";
import { CourtBoard } from "@/features/admin/components/court-board";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/auth/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tổng quan" };

type Todo = { icon: LucideIcon; title: string; text: string; href: string };

/** Vạch chéo thay cho cột trống, như các cột của biểu đồ phễu trong giao diện mẫu */
const HATCH =
  "bg-[repeating-linear-gradient(135deg,transparent_0_5px,var(--color-border)_5px_6px)] border border-border";

const CARD = "rounded-3xl bg-background p-5";

/** Số tiền gọn cho con số lớn: 12,5 tr, 1,2 tỷ */
function compactMoney(value: number): { text: string; unit: string } {
  const fmt = (n: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
  if (value >= 1e9) return { text: fmt(value / 1e9), unit: "tỷ đồng" };
  if (value >= 1e6) return { text: fmt(value / 1e6), unit: "triệu đồng" };
  if (value >= 1e3) return { text: fmt(value / 1e3), unit: "nghìn đồng" };
  return { text: fmt(value), unit: "đồng" };
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** Chênh lệch so với kỳ trước (%), `null` khi kỳ trước chưa có dữ liệu để so */
const delta = (now: number, prev: number) =>
  prev ? Math.round(((now - prev) / prev) * 100) : null;

function Delta({ value, inverse }: { value: number | null; inverse?: boolean }) {
  if (value === null) return <span className="text-xs text-muted-foreground">—</span>;
  const up = value >= 0;
  const good = inverse ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center text-xs font-medium",
        good ? "text-primary" : "text-destructive",
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {Math.abs(value)}%
    </span>
  );
}

/**
 * Tổng quan admin theo giao diện dashboard mẫu: hàng thẻ số liệu (thẻ cuối nổi bật), phễu từ đơn mới
 * đến doanh thu có chọn kỳ, biểu đồ doanh thu theo ngày, việc cần xử lý về phòng, phòng mới, lối tắt.
 */
export default async function AdminDashboardPage({ searchParams }: PageProps<"/admin">) {
  const account = await requireAdmin();
  if (account.kind === "partner") redirect(routes.adminCourtBookings);
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const range = parseRange({
    range: one(params.range),
    from: one(params.from),
    to: one(params.to),
  });

  const demo = one(params.demo) === "1";
  const thisMonth = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })
    .format(new Date())
    .slice(0, 7);
  const monthParam = one(params.commission);
  const commissionMonth =
    monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : thisMonth;
  const [stats, realRevenue, realToday, board] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtStats(token),
      api.revenue(token, range),
      api.today(token),
      api.boardOverview(token),
    ]),
  );
  // Hoa hồng đối tác chỉ hiện với vai trò được xem Đối soát; không có quyền thì ẩn khối, không chuyển trang
  const commission = demo
    ? null
    : await loadAdminOptional((api, token) => api.commissionSummary(token, commissionMonth));
  // Xem trước giao diện bằng dữ liệu mẫu (`?demo=1`), luôn có biểu ngữ báo rõ
  const revenue = demo ? demoRevenue(range) : realRevenue;
  const today = demo ? demoToday() : realToday;
  const isEmpty =
    realRevenue.orders === 0 && realToday.bookings.length === 0 && realToday.messages.length === 0;

  const average = revenue.orders ? Math.round(revenue.revenue / revenue.orders) : 0;
  const money = compactMoney(revenue.revenue);
  const peak = Math.max(...revenue.series.map((point) => point.amount), 0);

  const kpis = [
    {
      label: "Doanh thu",
      value: money.text,
      suffix: money.unit,
      change: delta(revenue.revenue, revenue.prevRevenue),
    },
    {
      label: "Đơn đặt",
      value: String(revenue.orders),
      change: delta(revenue.orders, revenue.prevOrders),
    },
    {
      label: "Giá trị TB / đơn",
      value: compactMoney(average).text,
      suffix: compactMoney(average).unit,
    },
    { label: "Đã nhận sân", value: String(revenue.checkedIn) },
    {
      label: "Tỉ lệ huỷ",
      value: `${pct(revenue.cancelled, revenue.orders)}%`,
      change: delta(revenue.cancelled, revenue.prevCancelled),
      inverse: true,
    },
    { label: "Sân hiển thị", value: `${stats.active}/${stats.total}` },
  ];

  const funnel = [
    { label: "Đơn mới", value: revenue.orders, unit: "đơn", pill: "bg-accent" },
    { label: "Đã thanh toán", value: revenue.paid, unit: "đơn" },
    { label: "Đã nhận sân", value: revenue.checkedIn, unit: "đơn" },
    { label: "Đang chơi", value: revenue.staying, unit: "đơn" },
    { label: "Đã trả sân", value: revenue.checkedOut, unit: "đơn" },
  ];
  const funnelPeak = Math.max(revenue.orders, 1);

  const todos: Todo[] = [
    stats.noPartner > 0 && {
      icon: Building2,
      title: `${stats.noPartner} sân chưa gán đối tác`,
      text: "Gán đối tác để sân có tài khoản nhận tiền và báo cáo đúng.",
      href: routes.adminCourts,
    },
    stats.noPrice > 0 && {
      icon: Tag,
      title: `${stats.noPrice} sân chưa có giá`,
      text: "Sân chưa có khung giờ và giá thì khách không đặt được.",
      href: routes.adminCourts,
    },
    stats.hidden > 0 && {
      icon: EyeOff,
      title: `${stats.hidden} sân đang ẩn khỏi website`,
      text: "Kiểm tra lại nếu không cố ý ẩn.",
      href: `${routes.adminCourts}?status=hidden`,
    },
  ].filter((todo): todo is Todo => Boolean(todo));

  const sections: SortableSection[] = [
    {
      id: "kpi",
      label: "Số liệu chính",
      node: (
        <section aria-label="Số liệu chính">
          <ul className="grid grid-cols-2 gap-3 @2xl/main:grid-cols-4 @5xl/main:grid-cols-7">
            {kpis.map((kpi) => (
              <li
                key={kpi.label}
                className="flex flex-col justify-between gap-6 rounded-3xl bg-background p-4"
              >
                <span className="text-sm text-muted-foreground">{kpi.label}</span>
                <span>
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-4xl leading-none font-medium tabular-nums">
                      {kpi.value}
                    </span>
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {kpi.suffix ?? ""}
                    </span>
                    {kpi.change !== undefined && <Delta value={kpi.change} inverse={kpi.inverse} />}
                  </span>
                </span>
              </li>
            ))}
            <li className="col-span-2 flex flex-col justify-between gap-6 rounded-3xl bg-primary p-4 text-primary-foreground @2xl/main:col-span-2 @5xl/main:col-span-1">
              <span className="text-sm opacity-80">Tỉ lệ thanh toán</span>
              <span className="block text-4xl leading-none font-medium tabular-nums">
                {pct(revenue.paid, revenue.orders)}%
              </span>
            </li>
          </ul>
        </section>
      ),
    },
    {
      id: "funnel",
      label: "Doanh thu và đặt sân",
      node: (
        <section aria-labelledby="funnel-heading" className={cn(CARD, "sm:p-6")}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="funnel-heading" className="text-xl font-semibold">
                Doanh thu và đặt sân
              </h2>
              <p className="text-sm text-muted-foreground">
                Từ đơn mới đến doanh thu · {rangeCaption(range)}
              </p>
            </div>
            <RangeToggle value={range} demo={demo} />
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3 @3xl/main:grid-cols-3 @5xl/main:grid-cols-6">
            {funnel.map((step, i) => (
              <li key={step.label} className="flex flex-col gap-4 rounded-3xl bg-muted p-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate rounded-full bg-background px-3 py-1 text-xs font-medium",
                      step.pill,
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="flex items-center text-xs text-muted-foreground">
                    {i === 0 ? "100%" : `${pct(step.value, funnel[i - 1].value)}%`}
                    <ChevronRight aria-hidden className="size-3" />
                  </span>
                </div>
                <div className="flex h-28 items-end">
                  <div
                    className={cn("w-full rounded-xl", HATCH)}
                    style={{ height: `${Math.max(pct(step.value, funnelPeak), 8)}%` }}
                  />
                </div>
                <p className="flex items-baseline gap-1.5">
                  <span className="text-4xl leading-none font-medium tabular-nums">
                    {step.value}
                  </span>
                  <span className="text-sm text-muted-foreground">{step.unit}</span>
                </p>
              </li>
            ))}
            <li className="flex flex-col gap-4 rounded-3xl bg-muted p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">
                  Doanh thu
                </span>
                <span className="text-xs text-muted-foreground">
                  {average ? `${compactMoney(average).text} / đơn` : ""}
                </span>
              </div>
              <div className="flex h-28 items-center">
                <div className="h-5 w-full rounded-full bg-primary" />
              </div>
              <p className="flex items-baseline gap-1.5">
                <span className="text-4xl leading-none font-medium tabular-nums">{money.text}</span>
                <span className="text-sm text-muted-foreground">
                  {money.unit.replace(" đồng", "")}
                </span>
              </p>
            </li>
          </ul>
        </section>
      ),
    },
    {
      id: "chart",
      label: "Doanh thu theo ngày",
      node: (
        <section aria-labelledby="chart-heading" className={CARD}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="chart-heading" className="text-lg font-semibold">
                Doanh thu theo ngày
              </h2>
              <p className="text-sm text-muted-foreground">
                Tổng {formatMoney(revenue.revenue)} · {rangeCaption(range)}
              </p>
            </div>
            <Delta value={delta(revenue.revenue, revenue.prevRevenue)} />
          </div>
          <div
            role="img"
            aria-label={`Biểu đồ cột doanh thu ${rangeCaption(range)}`}
            className="mt-6 flex h-44 items-end gap-[3px]"
          >
            {revenue.series.map((point) => (
              <div
                key={point.date}
                title={`${bucketLabel(point.date, revenue.bucket)}: ${formatMoney(point.amount)}`}
                className={cn(
                  "min-w-0 flex-1 rounded-t-md",
                  point.amount ? "bg-primary" : "bg-muted",
                )}
                style={{
                  height: `${point.amount && peak ? Math.max((point.amount / peak) * 100, 4) : 3}%`,
                }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>{bucketLabel(revenue.series[0].date, revenue.bucket)}</span>
            {peak === 0 && <span>Chưa có doanh thu trong kỳ</span>}
            <span>
              {bucketLabel(revenue.series[revenue.series.length - 1].date, revenue.bucket)}
            </span>
          </div>
        </section>
      ),
    },
    {
      id: "ranking",
      label: "Sân và khách nổi bật",
      node: (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @4xl/main:grid-cols-2">
          <RankingCard
            id="top-courts"
            title="Sân thu nhiều nhất"
            caption={rangeCaption(range)}
            empty="Chưa có khoản thu nào trong kỳ."
            rows={revenue.topCourts.map((item) => ({
              key: String(item.id),
              name: item.name,
              detail: `${item.orders} đơn`,
              amount: item.revenue,
            }))}
          />
          <RankingCard
            id="top-customers"
            title="Khách chi nhiều nhất"
            caption={rangeCaption(range)}
            empty="Chưa có khách nào thanh toán trong kỳ."
            rows={revenue.topCustomers.map((item) => ({
              key: item.phone,
              name: item.name,
              detail: `${item.phone} · ${item.orders} đơn`,
              amount: item.revenue,
            }))}
          />
        </div>
      ),
    },
    ...(commission
      ? [
          {
            id: "commission",
            label: "Hoa hồng từ đối tác",
            node: (
              <section aria-labelledby="commission-heading" className={CARD}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="commission-heading" className="text-lg font-semibold">
                      Hoa hồng từ đối tác
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Tháng {commission.month.slice(5)}/{commission.month.slice(0, 4)}
                      {commission.month === thisMonth
                        ? " · số tạm tính, đối soát chính thức lập sau khi hết tháng"
                        : ""}
                    </p>
                  </div>
                  <form method="get" className="flex items-center gap-2">
                    {(["range", "from", "to"] as const).map((name) =>
                      one(params[name]) ? (
                        <input key={name} type="hidden" name={name} value={one(params[name])} />
                      ) : null,
                    )}
                    <input
                      type="month"
                      name="commission"
                      defaultValue={commission.month}
                      max={thisMonth}
                      aria-label="Tháng xem hoa hồng"
                      className="h-10 rounded-xl border bg-background px-3 text-sm"
                    />
                    <Button type="submit" variant="outline" className="h-10 rounded-full px-4">
                      Xem
                    </Button>
                  </form>
                </div>
                <p className="mt-4 text-3xl font-semibold tabular-nums">
                  {formatMoney(commission.totalCommission)}
                </p>
                <p className="text-sm text-muted-foreground">
                  trên doanh thu {formatMoney(commission.totalRevenue)}
                </p>
                {commission.rows.length === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Chưa có đối tác nào có doanh thu trong tháng này.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-96 text-left text-sm">
                      <thead className="text-xs text-muted-foreground">
                        <tr>
                          <th className="pb-2 font-medium">Đối tác</th>
                          <th className="pb-2 text-right font-medium">Doanh thu</th>
                          <th className="pb-2 text-right font-medium">Tỉ lệ</th>
                          <th className="pb-2 text-right font-medium">Hoa hồng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {commission.rows.map((row) => (
                          <tr key={row.partnerId} className="border-t">
                            <td className="py-2 pr-3 font-medium">{row.partnerName}</td>
                            <td className="py-2 text-right tabular-nums">
                              {formatMoney(row.revenue)}
                            </td>
                            <td className="py-2 text-right tabular-nums">{row.rate}%</td>
                            <td className="py-2 text-right font-semibold tabular-nums">
                              {formatMoney(row.commission)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ),
          },
        ]
      : []),
    {
      id: "court-board",
      label: "Tình trạng sân",
      node: <CourtBoard initial={board} />,
    },
    {
      id: "cluster",
      label: "Đặt sân, tin nhắn và nhật ký",
      node: (
        <div className="grid gap-4 @4xl/main:grid-cols-3">
          <section aria-labelledby="today-heading" className={CARD}>
            <div className="flex items-center justify-between gap-4">
              <h2 id="today-heading" className="text-lg font-semibold">
                Đặt sân hôm nay
              </h2>
              <Link
                prefetch={false}
                href={routes.adminCourtBookings}
                className="flex items-center text-sm text-muted-foreground hover:text-foreground"
              >
                Tất cả đặt sân
                <ChevronRight aria-hidden className="size-4" />
              </Link>
            </div>
            {today.bookings.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Hôm nay chưa có đơn đặt sân.
              </p>
            ) : (
              <ul className="mt-3 divide-y">
                {today.bookings.slice(0, 5).map((booking) => {
                  const stage = bookingStage(booking);
                  return (
                    <li key={booking.id} className="flex items-start gap-4 py-2.5">
                      <span className="w-12 shrink-0 text-base font-medium tabular-nums">
                        {formatClock(booking.checkinAt)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{booking.guest}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {booking.room}
                          {booking.branch ? ` · ${booking.branch}` : ""}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium",
                          stage.className,
                        )}
                      >
                        {stage.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-labelledby="messages-heading" className={CARD}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="messages-heading" className="text-lg font-semibold">
                  Tin nhắn của khách
                </h2>
                <p className="text-sm text-muted-foreground">Cuộc trò chuyện chưa đọc</p>
              </div>
              {today.unreadTotal > 0 && (
                <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                  {today.unreadTotal} chưa đọc
                </span>
              )}
            </div>
            {today.messages.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Không có tin nhắn nào đang chờ.
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {today.messages.slice(0, 3).map((message) => (
                  <li key={message.id} className="rounded-2xl bg-muted p-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background text-xs font-semibold">
                        {message.customer.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {message.customer}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatAgo(message.at)}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-xs font-medium tabular-nums">
                        {message.unread}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-sm text-muted-foreground">
                      {message.preview}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <div className="flex flex-col gap-4">
            <section aria-labelledby="log-heading" className={CARD}>
              <h2 id="log-heading" className="text-lg font-semibold">
                Nhật ký nhận / trả sân
              </h2>
              {today.log.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Chưa có lượt nhận hoặc trả sân gần đây.
                </p>
              ) : (
                <ul className="mt-3 divide-y">
                  {today.log.slice(0, 3).map((entry) => (
                    <li key={entry.id} className="flex items-center gap-3 py-2">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                        {entry.kind === "checkin" ? (
                          <LogIn aria-hidden className="size-4" />
                        ) : (
                          <LogOut aria-hidden className="size-4" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {entry.guest} · {entry.kind === "checkin" ? "nhận sân" : "trả sân"}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {entry.room}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatAgo(entry.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="todo-heading" className={CARD}>
              <div className="flex items-center justify-between gap-4">
                <h2 id="todo-heading" className="text-lg font-semibold">
                  Cần xử lý
                </h2>
                {todos.length > 0 && (
                  <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                    {todos.length} việc
                  </span>
                )}
              </div>
              {todos.length === 0 ? (
                <p className="mt-3 flex items-center gap-3 rounded-2xl bg-muted p-4">
                  <CircleCheck aria-hidden className="size-6 shrink-0 text-primary" />
                  <span className="text-sm font-medium">Sân đều ổn, không có việc tồn.</span>
                </p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2">
                  {todos.map(({ icon: Icon, title, text, href }) => (
                    <li key={title}>
                      <Link
                        prefetch={false}
                        href={href}
                        className="flex items-center gap-3 rounded-2xl bg-muted p-3.5 transition-colors hover:bg-accent"
                      >
                        <Icon aria-hidden className="size-5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{title}</span>
                          <span className="block text-xs text-muted-foreground">{text}</span>
                        </span>
                        <ChevronRight
                          aria-hidden
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      ),
    },
  ];

  return (
    <>
      {(demo || isEmpty) && (
        <p className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-accent px-5 py-3 text-sm">
          <span className="font-medium">
            {demo
              ? "Đang xem dữ liệu mẫu, số liệu bên dưới không phải dữ liệu thật."
              : "Chưa có đơn đặt sân nào."}
          </span>
          <Link
            prefetch={false}
            href={demo ? routes.admin : `${routes.admin}?demo=1`}
            className="font-semibold underline underline-offset-4"
          >
            {demo ? "Tắt dữ liệu mẫu" : "Xem thử với dữ liệu mẫu"}
          </Link>
        </p>
      )}
      <SortableSections storageKey="admin-dashboard-order-v3" sections={sections} />
    </>
  );
}

/** Bảng xếp hạng ngắn (tối đa 5 dòng): thứ hạng, tên, chi tiết và số tiền thu được */
function RankingCard({
  id,
  title,
  caption,
  empty,
  rows,
}: {
  id: string;
  title: string;
  caption: string;
  empty: string;
  rows: { key: string; name: string; detail: string; amount: number }[];
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className={CARD}>
      <h2 id={`${id}-heading`} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">Tiền đã thu · {caption}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="mt-4 flex flex-col gap-2">
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-background text-sm font-semibold tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{row.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{row.detail}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatMoney(row.amount)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
