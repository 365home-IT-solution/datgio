import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { CorporateForm } from "@/features/corporate/components/corporate-form";
import { CloseCycleButton, EmployeeManager } from "@/features/corporate/components/corporate-panel";
import { idParam } from "@/features/warehouse/load";
import { loadCorporate } from "@/features/corporate/load";
import { formatQty } from "@/features/warehouse/format";

export const metadata: Metadata = { title: "Khách doanh nghiệp" };

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const day = (text: string) => text.split("-").reverse().join("/");

export default async function EditCorporatePage({
  params,
}: PageProps<"/admin/court-corporate/[id]">) {
  const id = idParam((await params).id);
  const [account, employees, statement] = await loadCorporate((api, token) =>
    Promise.all([api.get(token, id), api.employees(token, id), api.statement(token, id)]),
  );
  return (
    <>
      <AdminPageHeader
        title={account.companyName}
        description={`Kỳ hiện tại từ ${day(account.cycleStartDate)}: đã dùng ${formatQty(account.hoursUsed)} / ${formatQty(account.monthlyHourQuota)} giờ, còn ${formatQty(account.hoursRemaining)} giờ.`}
      />
      <CorporateForm account={account} />
      <EmployeeManager accountId={account.id} employees={employees} />

      <section aria-label="Bảng kê kỳ hiện tại" className="rounded-3xl bg-background p-5 md:p-8">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Bảng kê kỳ hiện tại</h2>
            <p className="text-sm text-muted-foreground">
              Từ {day(statement.periodFrom)} đến {day(statement.periodTo)}: {statement.items.length}{" "}
              đơn, {formatQty(statement.totalHours)} giờ, giá trị tham chiếu{" "}
              {formatMoney(statement.totalReferenceValue)}. Công ty thanh toán theo bảng kê này, rồi
              chốt kỳ để về 0 giờ.
            </p>
          </div>
          <CloseCycleButton accountId={account.id} />
        </div>
        {statement.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Kỳ này chưa có đơn nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-2xl text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-normal">Mã đơn</th>
                  <th className="py-2 pr-4 font-normal">Người đặt</th>
                  <th className="py-2 pr-4 font-normal">Sân</th>
                  <th className="py-2 pr-4 font-normal">Khung giờ</th>
                  <th className="py-2 pr-4 text-right font-normal">Giờ</th>
                  <th className="py-2 text-right font-normal">Giá trị</th>
                </tr>
              </thead>
              <tbody>
                {statement.items.map((item) => (
                  <tr key={item.id} className="border-t align-top">
                    <td className="py-2 pr-4">
                      {item.code}
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      {item.buyerName}
                      <span className="block text-xs text-muted-foreground">{item.buyerPhone}</span>
                    </td>
                    <td className="py-2 pr-4">{item.courtName}</td>
                    <td className="py-2 pr-4">
                      {item.slots.map((slot, index) => (
                        <span key={index} className="block">
                          {day(slot.date)} {clock(slot.startMinute)}-{clock(slot.endMinute)}
                        </span>
                      ))}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatQty(item.hours)}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatMoney(item.referenceValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
