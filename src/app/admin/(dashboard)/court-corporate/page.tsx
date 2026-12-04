import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { loadCorporate } from "@/features/corporate/load";
import { formatQty } from "@/features/warehouse/format";

export const metadata: Metadata = { title: "Khách doanh nghiệp" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_6rem_9rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Công ty có hạn mức giờ sân mỗi kỳ dùng chung cho nhân viên (như CorporateAccountResource của 365sport) */
export default async function CourtCorporatePage({
  searchParams,
}: PageProps<"/admin/court-corporate">) {
  const params = await searchParams;
  const status = one(params.status) === "suspended" ? "suspended" : undefined;
  const accounts = await loadCorporate((api, token) => api.list(token, { status }));
  const link = (next?: "suspended") =>
    next ? `${routes.adminCourtCorporates}?status=${next}` : routes.adminCourtCorporates;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Khách doanh nghiệp</h1>
          <p className="text-sm text-muted-foreground">
            Công ty có hạn mức giờ sân mỗi kỳ, nhân viên đặt tại quầy và công ty trả một lần mỗi kỳ.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminCourtCorporateNew}>
            <Plus aria-hidden />
            Thêm công ty
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách công ty"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link(), active: !status },
              { label: "Tạm ngưng", href: link("suspended"), active: status === "suspended" },
            ]}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Công ty", "Liên hệ", "Nhân viên", "Giờ đã dùng", "Trạng thái"]}
        />
        {accounts.length === 0 ? (
          <EmptyRows>Chưa có công ty nào.</EmptyRows>
        ) : (
          accounts.map((account) => (
            <TableRow key={account.id} cols={COLS} href={routes.adminCourtCorporate(account.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={account.companyName} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{account.companyName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {account.taxCode ? `MST ${account.taxCode}` : "Chưa có mã số thuế"}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{account.contactName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {account.contactPhone}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {account.employeeCount ?? 0}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatQty(account.hoursUsed)} / {formatQty(account.monthlyHourQuota)} giờ
              </span>
              <span>
                <StatusPill tone={account.status === "active" ? "good" : "neutral"}>
                  {account.status === "active" ? "Hoạt động" : "Tạm ngưng"}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
