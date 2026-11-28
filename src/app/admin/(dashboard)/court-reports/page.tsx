import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { RangeToggle } from "@/features/admin/components/range-toggle";
import { formatMoney } from "@/features/admin/format";
import { parseRange, rangeCaption } from "@/features/admin/revenue-range";
import type { CourtBookingReport, CourtEndOfDayReport, CourtRevenueReport } from "@/types/admin";

export const metadata: Metadata = { title: "Báo cáo" };

const CARD = "rounded-3xl bg-background p-5";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Nhãn ngày `YYYY-MM-DD` hoặc tháng `YYYY-MM` gọn: 05/11 hoặc T11 */
const shortDate = (date: string) =>
  date.length === 7 ? `T${Number(date.slice(5, 7))}` : `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/**
 * Báo cáo đặt sân theo `ReportController` của 365sport: doanh thu từng sân, đặt sân theo thời gian và tỷ lệ huỷ, báo cáo
 * cuối ngày. Kỳ lọc theo ngày tạo đơn; doanh thu là tiền thực thu của đơn đã thanh toán.
 */
export default async function CourtReportsPage({
  searchParams,
}: PageProps<"/admin/court-reports">) {
  const params = await searchParams;
  const range = parseRange(one(params.range));
  const [revenue, bookings, endOfDay] = await loadAdmin((api, token) =>
    Promise.all([
      api.courtReport<CourtRevenueReport>(token, "revenue", range),
      api.courtReport<CourtBookingReport>(token, "bookings", range),
      api.courtReport<CourtEndOfDayReport>(token, "end-of-day", range),
    ]),
  );
  const peak = Math.max(...bookings.bookingsOverTime.map((point) => point.count), 1);
  const cancel = bookings.cancellation;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Báo cáo</h1>
          <p className="text-sm text-muted-foreground">
            {rangeCaption(range)} · {revenue.period.start} đến {revenue.period.end}. Kỳ tính theo
            ngày tạo đơn.
          </p>
        </div>
        <RangeToggle value={range} />
      </section>

      <section aria-labelledby="eod-heading" className={CARD}>
        <h2 id="eod-heading" className="text-lg font-semibold">
          Báo cáo cuối ngày
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 @2xl/main:grid-cols-4">
          {[
            ["Thu", formatMoney(endOfDay.summary.thu)],
            ["Chi (hoàn tiền)", formatMoney(endOfDay.summary.chi)],
            ["Thu trừ chi", formatMoney(endOfDay.summary.thuChi)],
            ["Đơn đã thanh toán", String(endOfDay.salesSummary.totalOrders)],
            ["Tiền mặt", formatMoney(endOfDay.paymentMethods.cash)],
            ["Chuyển khoản", formatMoney(endOfDay.paymentMethods.transfer)],
            ["Tổng giá trị đơn", formatMoney(endOfDay.salesSummary.totalRevenue)],
            ["Thực thu", formatMoney(endOfDay.salesSummary.totalActualCollected)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-muted p-4">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="revenue-heading" className={CARD}>
        <h2 id="revenue-heading" className="text-lg font-semibold">
          Doanh thu theo sân
        </h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 font-normal">Sân</th>
              <th className="py-2 text-right font-normal">Doanh số (đơn)</th>
              <th className="py-2 text-right font-normal">Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {revenue.courts.map((court) => (
              <tr key={court.courtId} className="border-b last:border-0">
                <td className="py-2">{court.courtName}</td>
                <td className="py-2 text-right tabular-nums">{court.salesCount}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(court.revenue)}</td>
              </tr>
            ))}
            <tr className="font-medium">
              <td className="py-2">Tổng cộng</td>
              <td className="py-2 text-right tabular-nums">{revenue.total.salesCount}</td>
              <td className="py-2 text-right tabular-nums">{formatMoney(revenue.total.revenue)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section aria-labelledby="booking-heading" className={CARD}>
        <h2 id="booking-heading" className="text-lg font-semibold">
          Đặt sân theo thời gian
        </h2>
        <div
          role="img"
          aria-label="Số đơn đặt sân theo ngày"
          className="mt-4 flex h-40 items-end gap-1 overflow-x-auto"
        >
          {bookings.bookingsOverTime.map((point) => (
            <div key={point.date} className="flex min-w-6 flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {point.count || ""}
              </span>
              <div
                className="w-full rounded-t bg-primary"
                style={{ height: `${Math.max((point.count / peak) * 100, point.count ? 4 : 1)}%` }}
              />
              <span className="text-[10px] text-muted-foreground">{shortDate(point.date)}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-6 @3xl/main:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium">Nhân viên tạo nhiều đơn nhất</h3>
            {bookings.topStaff.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Chưa có đơn do nhân viên tạo.</p>
            ) : (
              <ol className="mt-2 flex flex-col gap-1 text-sm">
                {bookings.topStaff.map((staff, index) => (
                  <li key={staff.userId ?? index} className="flex justify-between gap-3">
                    <span className="truncate">
                      {index + 1}. {staff.name}
                    </span>
                    <span className="tabular-nums">{staff.bookingsCount} đơn</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div>
            <h3 className="text-sm font-medium">Huỷ và vắng mặt</h3>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              {[
                ["Tổng đơn", cancel.totalBookings],
                ["Quá hạn thanh toán", cancel.paymentExpiredCount],
                ["Huỷ khác", cancel.cancelledCount],
                ["Vắng mặt", cancel.noShowCount],
                ["Đã nhận sân", cancel.stayedCount],
                ["Tỷ lệ huỷ", `${cancel.cancelledRatePct}%`],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-2 rounded-xl bg-muted px-3 py-2"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
