import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { HrPartnerMonthBar } from "@/features/admin/components/hr-toolbar";
import { HrPayButtons, HrPeriodActions } from "@/features/admin/components/hr-payroll-actions";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { one, pickMonth } from "@/features/admin/hr-data";

export const metadata: Metadata = { title: "Bảng lương" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_7rem_7rem_7rem_7rem_8rem_minmax(0,1.2fr)]";

async function Payroll({ searchParams }: Pick<PageProps<"/admin/hr/payroll">, "searchParams">) {
  const params = await searchParams;
  const month = pickMonth(one(params.month));
  const partners = await loadAdmin((api, token) => api.settlementPartners(token));
  const partnerId = partners.find((p) => p.id === one(params.partnerId))?.id ?? partners[0]?.id;
  const report = partnerId
    ? await loadAdmin((api, token) => api.hrPayroll(token, { partnerId, month }))
    : null;
  const closed = report?.status === "closed";

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Bảng lương</h1>
          <p className="text-sm text-muted-foreground">
            {report
              ? `${report.employeeCount} nhân viên, tổng ${formatMoney(report.totalAmount)}. `
              : ""}
            Lương = cơ bản (trừ ngày vắng) + theo lượt + phụ cấp − khấu trừ. Chốt kỳ để lưu phiếu
            lương cố định.
          </p>
        </div>
        {report && partnerId && (
          <HrPeriodActions
            key={`${partnerId}-${month}-${report.status}`}
            partnerId={partnerId}
            month={month}
            periodId={report.period?.id ?? null}
            closed={closed}
          />
        )}
      </section>

      <ListCard
        label="Bảng lương"
        toolbar={
          partnerId && (
            <>
              <HrPartnerMonthBar
                base={routes.adminHrPayroll}
                partners={partners}
                partnerId={partnerId}
                month={month}
              />
              <StatusPill tone={closed ? "dark" : "warn"}>
                {closed ? "Đã chốt" : "Tạm tính"}
              </StatusPill>
            </>
          )
        }
      >
        <TableHead
          cols={COLS}
          labels={[
            "Nhân viên",
            "Công",
            "Lương cơ bản",
            "Theo lượt",
            "Phụ cấp",
            "Thực nhận",
            "Thanh toán",
          ]}
        />
        {!report || report.slips.length === 0 ? (
          <EmptyRows>Chưa có nhân viên để tính lương.</EmptyRows>
        ) : (
          report.slips.map((slip) => (
            <TableRow key={slip.employeeId} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{slip.employeeName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {slip.employeeCode ?? ""} · Vắng {slip.daysAbsent}, phép {slip.daysLeave}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">{slip.daysPresent}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(slip.baseAmount - slip.absenceDeduction)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(slip.pieceRateAmount)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(slip.allowancesTotal - slip.deductionsTotal)}
              </span>
              <span className="text-sm font-semibold tabular-nums">
                {formatMoney(slip.finalAmount)}
              </span>
              <span className="hidden text-sm md:flex md:justify-end">
                {!closed ? (
                  <span className="text-xs text-muted-foreground">Chốt kỳ để thanh toán</span>
                ) : slip.paidAt ? (
                  <StatusPill tone="good">
                    {slip.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản"} ·{" "}
                    {formatDateTime(slip.paidAt)}
                  </StatusPill>
                ) : (
                  <HrPayButtons slipId={slip.id} />
                )}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}

export default function HrPayrollPage(props: PageProps<"/admin/hr/payroll">) {
  return (
    <Suspense>
      <Payroll searchParams={props.searchParams} />
    </Suspense>
  );
}
