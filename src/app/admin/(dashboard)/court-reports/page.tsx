import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { RangeToggle } from "@/features/admin/components/range-toggle";
import { formatMoney } from "@/features/admin/format";
import { formatMinute } from "@/features/admin/court-booking";
import { parseRange, rangeCaption } from "@/features/admin/revenue-range";
import type {
  CourtBookingReport,
  CourtCustomerReport,
  CourtEndOfDayReport,
  CourtFinanceReport,
  CourtOccupancyReport,
  CourtReceptionReport,
  CourtRevenueReport,
} from "@/types/admin";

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
  const range = parseRange({
    range: one(params.range),
    from: one(params.from),
    to: one(params.to),
  });
  const [revenue, bookings, endOfDay, customers, occupancy, reception, finance] = await loadAdmin(
    (api, token) =>
      Promise.all([
        api.courtReport<CourtRevenueReport>(token, "revenue", range),
        api.courtReport<CourtBookingReport>(token, "bookings", range),
        api.courtReport<CourtEndOfDayReport>(token, "end-of-day", range),
        api.courtReport<CourtCustomerReport>(token, "customers", range),
        api.courtReport<CourtOccupancyReport>(token, "courts", range),
        api.courtReport<CourtReceptionReport>(token, "reception", range),
        api.courtReport<CourtFinanceReport>(token, "finance", range),
      ]),
  );
  const financePeak = Math.max(...finance.series.map((point) => Math.max(point.thu, point.chi)), 1);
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
            ["Chi phí vật tư (xuất kho)", formatMoney(endOfDay.summary.expense)],
            ["Lợi nhuận", formatMoney(endOfDay.summary.profit)],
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
        <dl className="mt-4 grid grid-cols-2 gap-4">
          {[
            [
              "Trong đó doanh thu bán gói nhiều buổi",
              formatMoney(revenue.total.packageRevenue ?? 0),
            ],
            ["Chi phí vật tư (xuất kho)", formatMoney(revenue.total.expense)],
            ["Lợi nhuận (doanh thu trừ chi phí vật tư)", formatMoney(revenue.total.profit)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-muted p-4">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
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

      <section aria-labelledby="finance-heading" className={CARD}>
        <h2 id="finance-heading" className="text-lg font-semibold">
          Tài chính
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 @2xl/main:grid-cols-4">
          {[
            ["Thu", formatMoney(finance.summary.thu)],
            ["Hoàn tiền", formatMoney(finance.summary.chi)],
            ["Thu ròng", formatMoney(finance.summary.net)],
            ["Chi phí vật tư (xuất kho)", formatMoney(finance.summary.expense)],
            ["Lợi nhuận", formatMoney(finance.summary.profit)],
            ["Còn phải thu (đơn đã xác nhận)", formatMoney(finance.receivable)],
            [
              "Đơn chờ thanh toán",
              `${finance.pendingBookings.count} đơn · ${formatMoney(finance.pendingBookings.amount)}`,
            ],
            [
              "Hoàn tiền đang chờ",
              `${finance.pendingRefunds.count} khoản · ${formatMoney(finance.pendingRefunds.amount)}`,
            ],
            [
              "Giảm giá khuyến mãi",
              formatMoney(finance.discounts.promotion + finance.discounts.system),
            ],
            ["Giảm giá bằng mã", formatMoney(finance.discounts.coupon)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-muted p-4">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div
          role="img"
          aria-label="Tiền thu và hoàn theo ngày"
          className="mt-6 flex h-40 items-end gap-1 overflow-x-auto"
        >
          {finance.series.map((point) => (
            <div key={point.date} className="flex min-w-6 flex-1 flex-col items-center gap-1">
              <div className="flex h-28 w-full items-end gap-0.5">
                <div
                  className="w-1/2 rounded-t bg-primary"
                  title={`Thu ${formatMoney(point.thu)}`}
                  style={{
                    height: `${Math.max((point.thu / financePeak) * 100, point.thu ? 4 : 1)}%`,
                  }}
                />
                <div
                  className="w-1/2 rounded-t bg-muted-foreground/40"
                  title={`Hoàn ${formatMoney(point.chi)}`}
                  style={{
                    height: `${Math.max((point.chi / financePeak) * 100, point.chi ? 4 : 1)}%`,
                  }}
                />
              </div>
              <span className="text-[10px] text-muted-foreground">{shortDate(point.date)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Cột đậm là tiền thu, cột nhạt là hoàn tiền. Chi phí vật tư tính theo phiếu xuất kho (số
          lượng nhân đơn giá vật tư); lợi nhuận là thu trừ chi phí vật tư.
        </p>
        {finance.expenseByCategory.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-medium">Chi phí vật tư theo nhóm</h3>
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {finance.expenseByCategory.map((row) => (
                <li
                  key={row.name}
                  className="flex justify-between gap-2 rounded-xl bg-muted px-3 py-2"
                >
                  <span className="text-muted-foreground">{row.name}</span>
                  <span className="tabular-nums">{formatMoney(row.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-labelledby="occupancy-heading" className={CARD}>
        <h2 id="occupancy-heading" className="text-lg font-semibold">
          Công suất và xếp hạng sân
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Công suất = khung giờ đã đặt trên khung giờ có thể bán, tính theo ngày chơi trong kỳ:{" "}
          {occupancy.total.slotsBooked}/{occupancy.total.slotsAvailable} (
          {occupancy.total.occupancyPct}
          %).
        </p>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 font-normal">Hạng</th>
              <th className="py-2 font-normal">Sân</th>
              <th className="py-2 text-right font-normal">Đơn</th>
              <th className="py-2 text-right font-normal">Doanh thu</th>
              <th className="py-2 text-right font-normal">Công suất</th>
            </tr>
          </thead>
          <tbody>
            {occupancy.courts.map((court) => (
              <tr key={court.courtId} className="border-b last:border-0">
                <td className="py-2 tabular-nums">{court.rank}</td>
                <td className="py-2">{court.courtName}</td>
                <td className="py-2 text-right tabular-nums">{court.ordersCount}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(court.revenue)}</td>
                <td className="py-2 text-right tabular-nums">
                  {court.slotsBooked}/{court.slotsAvailable} · {court.occupancyPct}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {occupancy.peakHours.length > 0 && (
          <p className="mt-4 text-sm">
            <span className="text-muted-foreground">Khung giờ đặt nhiều nhất: </span>
            {occupancy.peakHours
              .map((hour) => `${formatMinute(hour.startMinute)} (${hour.slotsBooked})`)
              .join(", ")}
          </p>
        )}
      </section>

      <section aria-labelledby="customer-heading" className={CARD}>
        <h2 id="customer-heading" className="text-lg font-semibold">
          Khách hàng
        </h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 @2xl/main:grid-cols-4">
          {[
            ["Khách mới", String(customers.newCustomers)],
            ["Khách có đơn thanh toán", String(customers.activeCustomers)],
            [
              "Khách quay lại (từ 2 đơn)",
              `${customers.repeatCustomers} (${customers.repeatRatePct}%)`,
            ],
            ["Đơn của khách vãng lai", `${customers.guestOrders} (${customers.guestRatePct}%)`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-muted p-4">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-lg font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 grid gap-6 @3xl/main:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium">Khách chi tiêu nhiều nhất</h3>
            {customers.topCustomers.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Chưa có đơn của khách đăng ký.</p>
            ) : (
              <ol className="mt-2 flex flex-col gap-1 text-sm">
                {customers.topCustomers.map((customer, index) => (
                  <li key={customer.customerId ?? index} className="flex justify-between gap-3">
                    <span className="truncate">
                      {index + 1}. {customer.name}
                      {customer.phone ? ` · ${customer.phone}` : ""}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {customer.ordersCount} đơn · {formatMoney(customer.spent)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div>
            <h3 className="text-sm font-medium">Khách theo hạng thành viên</h3>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              {customers.byTier.map((row) => (
                <div
                  key={row.tier}
                  className="flex justify-between gap-2 rounded-xl bg-muted px-3 py-2"
                >
                  <dt className="truncate text-muted-foreground">{row.tier}</dt>
                  <dd className="tabular-nums">{row.customers}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section aria-labelledby="reception-heading" className={CARD}>
        <h2 id="reception-heading" className="text-lg font-semibold">
          Lễ tân
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {reception.totalCheckIns} lượt nhận sân, {reception.totalCheckOuts} lượt trả sân,{" "}
          {reception.noShowCount} đơn vắng mặt trong kỳ.
        </p>
        {reception.staff.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Chưa có lượt nhận hoặc trả sân.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 font-normal">Nhân viên</th>
                <th className="py-2 text-right font-normal">Nhận sân</th>
                <th className="py-2 text-right font-normal">Trả sân</th>
              </tr>
            </thead>
            <tbody>
              {reception.staff.map((row) => (
                <tr key={row.userId ?? "system"} className="border-b last:border-0">
                  <td className="py-2">{row.name}</td>
                  <td className="py-2 text-right tabular-nums">{row.checkIns}</td>
                  <td className="py-2 text-right tabular-nums">{row.checkOuts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
