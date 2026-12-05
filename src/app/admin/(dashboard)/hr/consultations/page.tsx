import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  HrConsultationDelete,
  HrConsultationDialog,
} from "@/features/admin/components/hr-consultation-actions";
import { HrPartnerMonthBar } from "@/features/admin/components/hr-toolbar";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { one, pickMonth } from "@/features/admin/hr-data";

export const metadata: Metadata = { title: "Nhật ký tư vấn" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_9rem_4rem]";

async function Consultations({
  searchParams,
}: Pick<PageProps<"/admin/hr/consultations">, "searchParams">) {
  const params = await searchParams;
  const month = pickMonth(one(params.month));
  const page = Math.max(1, Number(one(params.page)) || 1);
  const partners = await loadAdmin((api, token) => api.settlementPartners(token));
  const partnerId = partners.find((p) => p.id === one(params.partnerId))?.id ?? partners[0]?.id;
  const [list, staff] = partnerId
    ? await Promise.all([
        loadAdmin((api, token) => api.hrConsultations(token, { partnerId, month, page })),
        loadAdmin((api, token) => api.hrAttendance(token, { partnerId, month })),
      ])
    : [null, null];
  const pages = list ? Math.max(1, Math.ceil(list.total / list.limit)) : 1;
  const link = (nextPage: number) =>
    `${routes.adminHrConsultations}?partnerId=${partnerId}&month=${month}&page=${nextPage}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Nhật ký tư vấn</h1>
          <p className="text-sm text-muted-foreground">
            Mỗi lượt tư vấn khách được tính vào lương theo lượt của nhân viên có loại lương theo
            lượt.
          </p>
        </div>
        {staff && <HrConsultationDialog employees={staff.employees} />}
      </section>

      <ListCard
        label="Nhật ký tư vấn"
        toolbar={
          partnerId && (
            <HrPartnerMonthBar
              base={routes.adminHrConsultations}
              partners={partners}
              partnerId={partnerId}
              month={month}
            />
          )
        }
      >
        <TableHead cols={COLS} labels={["Nhân viên", "Khách", "Nội dung", "Thời điểm", "Xoá"]} />
        {!list || list.items.length === 0 ? (
          <EmptyRows>Chưa có lượt tư vấn nào trong tháng.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.employeeName}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {[item.customerName, item.customerPhone].filter(Boolean).join(" · ") || "—"}
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">{item.note ?? "—"}</span>
              <span className="hidden text-sm md:block">{formatDateTime(item.consultedAt)}</span>
              <span className="md:flex md:justify-end">
                <HrConsultationDelete id={item.id} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

export default function HrConsultationsPage(props: PageProps<"/admin/hr/consultations">) {
  return (
    <Suspense>
      <Consultations searchParams={props.searchParams} />
    </Suspense>
  );
}
