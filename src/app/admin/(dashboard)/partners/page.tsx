import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PartnerCreateDialog } from "@/features/admin/components/partner-create-dialog";
import { PartnerDeleteButton } from "@/features/admin/components/partner-delete-button";
import { PartnerContractDialog } from "@/features/admin/components/partner-contract-dialog";
import { PartnerDocumentsDialog } from "@/features/admin/components/partner-documents-dialog";
import { PartnerHistoryDialog } from "@/features/admin/components/partner-history-dialog";
import { PartnerPayosDialog } from "@/features/admin/components/partner-payos-dialog";
import { PartnerUsersDialog } from "@/features/admin/components/partner-users-dialog";
import { PartnerProfileDialog } from "@/features/admin/components/partner-profile-dialog";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Hồ sơ đối tác" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_5rem_7rem_minmax(0,34rem)]";
const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "1", label: "Đang hoạt động" },
  { value: "0", label: "Đã tắt" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Hồ sơ đối tác đã duyệt (như PartnerResource của 365sport): sửa thông tin pháp lý, ngân hàng và cấp lại mật khẩu chủ */
export default async function PartnersPage({ searchParams }: PageProps<"/admin/partners">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.active))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.partnerProfiles(token, { page, ...(filter !== "all" && { active: filter }) }),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (active: string, nextPage = 1) =>
    `${routes.adminPartners}?active=${active}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Hồ sơ đối tác</h1>
          <p className="text-sm text-muted-foreground">
            Đối tác đã duyệt: {list.total}. Sửa thông tin pháp lý, ngân hàng và cấp lại mật khẩu.
          </p>
        </div>
        <PartnerCreateDialog />
      </section>

      <ListCard
        label="Hồ sơ đối tác"
        toolbar={
          <FilterPill
            label="Hoạt động"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Cơ sở", "Người đại diện", "Gói", "Sân", "Trạng thái", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có đối tác nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  Sân thể thao
                  {item.taxCode ? ` · MST ${item.taxCode}` : ""}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{item.representativeName}</span>
                <span className="block truncate text-xs text-muted-foreground tabular-nums">
                  {item.phone}
                </span>
              </span>
              <span className="hidden min-w-0 text-sm md:block">
                <span className="block truncate">{item.planName ?? "Chưa có gói"}</span>
                {item.expiresAt && (
                  <span className="block truncate text-xs text-muted-foreground">
                    đến {formatDateTime(item.expiresAt)}
                  </span>
                )}
              </span>
              <span className="hidden text-sm md:block">
                {item.courtCount > 0 ? (
                  <Link
                    prefetch={false}
                    href={`${routes.adminCourts}?partner=${item.id}&partnerName=${encodeURIComponent(item.name)}`}
                    className="font-medium underline"
                    aria-label={`Xem ${item.courtCount} sân của ${item.name}`}
                  >
                    {item.courtCount} sân
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Chưa có</span>
                )}
              </span>
              <span className="text-sm">
                <StatusPill tone={item.isActive ? "good" : "neutral"}>
                  {item.isActive ? "Hoạt động" : "Đã tắt"}
                </StatusPill>
              </span>
              <span className="min-w-0 md:flex md:justify-end">
                <span className="flex flex-wrap justify-end gap-2">
                  <PartnerProfileDialog key={`${item.id}-${item.isActive}`} partner={item} />
                  <PartnerUsersDialog partner={item} />
                  <PartnerContractDialog partner={item} />
                  <PartnerPayosDialog partner={item} />
                  <PartnerDocumentsDialog partner={item} />
                  <PartnerHistoryDialog partner={item} />
                  <PartnerDeleteButton id={item.id} name={item.name} />
                </span>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(filter, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(filter, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
