import type { Metadata } from "next";
import Link from "next/link";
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
import { formatDateTime } from "@/features/admin/format";
import { loadAdminTeam } from "@/features/team/load";

export const metadata: Metadata = { title: "Đội nhóm" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_7rem_11rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Nhóm do khách tự lập, admin chỉ xem để tra soát khi có khiếu nại (như TeamResource của 365sport) */
export default async function TeamsAdminPage({ searchParams }: PageProps<"/admin/teams">) {
  const params = await searchParams;
  const search = one(params.search)?.trim() || undefined;
  const status = one(params.status) === "disbanded" ? "disbanded" : undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminTeam((api, token) =>
    api.adminList(token, { search, status, page }),
  );
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: { status?: string; page?: number }) => {
    const next = new URLSearchParams();
    if (search) next.set("search", search);
    const nextStatus = "status" in target ? target.status : status;
    if (nextStatus) next.set("status", nextStatus);
    if (target.page && target.page > 1) next.set("page", String(target.page));
    const text = next.toString();
    return text ? `${routes.adminTeams}?${text}` : routes.adminTeams;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Đội nhóm</h1>
          <p className="text-sm text-muted-foreground">
            Nhóm do khách tự lập. Khách tự quản lý nhóm trên website, admin chỉ xem để tra soát.
          </p>
        </div>
        <form action={routes.adminTeams} className="flex gap-2">
          <input
            name="search"
            defaultValue={search}
            placeholder="Tên nhóm, mã, trưởng nhóm"
            aria-label="Tìm nhóm"
            className="h-11 w-64 rounded-full border bg-background px-4 text-sm"
          />
          {status && <input type="hidden" name="status" value={status} />}
        </form>
      </section>

      <ListCard
        label="Danh sách nhóm"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link({ status: undefined }), active: !status },
              {
                label: "Đã giải tán",
                href: link({ status: "disbanded" }),
                active: status === "disbanded",
              },
            ]}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Nhóm", "Trưởng nhóm", "Thành viên", "Ngày tạo", "Trạng thái"]}
        />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có nhóm nào.</EmptyRows>
        ) : (
          result.items.map((team) => (
            <TableRow key={team.id} cols={COLS} href={routes.adminTeam(team.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={team.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{team.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    Mã {team.code}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{team.leaderName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {team.leaderPhone}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">{team.memberCount}</span>
              <span className="hidden text-sm md:block">{formatDateTime(team.createdAt)}</span>
              <span>
                <StatusPill tone={team.status === "active" ? "good" : "neutral"}>
                  {team.status === "active" ? "Hoạt động" : "Đã giải tán"}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link({ page: result.page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link({ page: result.page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
