import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { HrEmployeeDialog } from "@/features/admin/components/hr-employee-dialog";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { loadHrOptions, one } from "@/features/admin/hr-data";

export const metadata: Metadata = { title: "Nhân viên" };

const COLS = "md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_8rem_7rem_6rem]";
const ACTIVE = [
  { value: "all", label: "Tất cả" },
  { value: "1", label: "Đang làm" },
  { value: "0", label: "Đã nghỉ" },
] as const;

async function Employees({ searchParams }: Pick<PageProps<"/admin/hr/employees">, "searchParams">) {
  const params = await searchParams;
  const partnerId = one(params.partnerId) ?? "";
  const active = ACTIVE.find((item) => item.value === one(params.active))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [options, list] = await Promise.all([
    loadHrOptions(),
    loadAdmin((api, token) =>
      api.hrEmployees(token, {
        page,
        ...(partnerId && { partnerId }),
        ...(active !== "all" && { active }),
      }),
    ),
  ]);
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (next: { partnerId?: string; active?: string; page?: number }) => {
    const query = new URLSearchParams();
    const p = next.partnerId ?? partnerId;
    const a = next.active ?? active;
    if (p) query.set("partnerId", p);
    if (a !== "all") query.set("active", a);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `${routes.adminHrEmployees}?${text}` : routes.adminHrEmployees;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Nhân viên</h1>
          <p className="text-sm text-muted-foreground">
            Hồ sơ nhân viên của từng đối tác: chức vụ, chi nhánh làm việc và cấu hình lương.
          </p>
        </div>
        <HrEmployeeDialog employee={null} options={options} defaultPartnerId={partnerId} />
      </section>

      <ListCard
        label="Nhân viên"
        toolbar={
          <>
            <FilterPill
              label="Đối tác"
              options={[
                { label: "Tất cả", href: link({ partnerId: "" }), active: partnerId === "" },
                ...options.partners.map((p) => ({
                  label: p.name,
                  href: link({ partnerId: p.id }),
                  active: p.id === partnerId,
                })),
              ]}
            />
            <FilterPill
              label="Tình trạng"
              options={ACTIVE.map((item) => ({
                label: item.label,
                href: link({ active: item.value }),
                active: item.value === active,
              }))}
            />
          </>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Nhân viên", "Đối tác", "Chức vụ", "Lương cơ bản", "Tình trạng", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có nhân viên nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={item.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.employeeCode ?? ""} {item.phone ?? ""}
                  </span>
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">{item.partnerName ?? "—"}</span>
              <span className="hidden truncate text-sm md:block">{item.positionName ?? "—"}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.baseAmount === null ? "—" : formatMoney(item.baseAmount)}
              </span>
              <span className="hidden text-sm md:block">
                <StatusPill tone={item.isActive ? "good" : "neutral"}>
                  {item.isActive ? "Đang làm" : "Đã nghỉ"}
                </StatusPill>
              </span>
              <span className="md:flex md:justify-end">
                <HrEmployeeDialog
                  key={`${item.id}-${item.name}-${item.baseAmount}-${item.isActive}`}
                  employee={item}
                  options={options}
                  defaultPartnerId={item.partnerId ?? ""}
                />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link({ page: page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link({ page: page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

export default function HrEmployeesPage(props: PageProps<"/admin/hr/employees">) {
  return (
    <Suspense>
      <Employees searchParams={props.searchParams} />
    </Suspense>
  );
}
