import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { HrAttendanceGrid } from "@/features/admin/components/hr-attendance-grid";
import { HrPartnerMonthBar } from "@/features/admin/components/hr-toolbar";
import { ListCard } from "@/features/admin/components/list-ui";
import { one, pickMonth } from "@/features/admin/hr-data";

export const metadata: Metadata = { title: "Chấm công" };

async function Attendance({
  searchParams,
}: Pick<PageProps<"/admin/hr/attendance">, "searchParams">) {
  const params = await searchParams;
  const month = pickMonth(one(params.month));
  const partners = await loadAdmin((api, token) => api.settlementPartners(token));
  const partnerId = partners.find((p) => p.id === one(params.partnerId))?.id ?? partners[0]?.id;

  const [data, report] = partnerId
    ? await Promise.all([
        loadAdmin((api, token) => api.hrAttendance(token, { partnerId, month })),
        loadAdmin((api, token) => api.hrPayroll(token, { partnerId, month })),
      ])
    : [null, null];

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Chấm công</h1>
        <p className="text-sm text-muted-foreground">
          Bấm vào ô để đổi trạng thái: có mặt, đi trễ, vắng, nghỉ phép, ngày nghỉ. Dữ liệu này là cơ
          sở tính bảng lương.
        </p>
      </section>
      <ListCard
        label="Chấm công"
        toolbar={
          partnerId && (
            <HrPartnerMonthBar
              base={routes.adminHrAttendance}
              partners={partners}
              partnerId={partnerId}
              month={month}
            />
          )
        }
      >
        {data && partnerId ? (
          <HrAttendanceGrid
            key={`${partnerId}-${month}-${data.records.length}`}
            month={month}
            data={data}
            locked={report?.status === "closed"}
          />
        ) : (
          <p className="p-4 text-sm text-muted-foreground">Chưa có đối tác nào.</p>
        )}
      </ListCard>
    </>
  );
}

export default function HrAttendancePage(props: PageProps<"/admin/hr/attendance">) {
  return (
    <Suspense>
      <Attendance searchParams={props.searchParams} />
    </Suspense>
  );
}
