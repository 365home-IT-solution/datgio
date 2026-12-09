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
import { loadAdminTournament } from "@/features/tournament/load";
import { TOURNAMENT_STATUS, type TournamentStatus } from "@/types/tournament";

export const metadata: Metadata = { title: "Giải đấu" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_11rem_7rem_8rem_9rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const day = (text: string) => text.split("-").reverse().join("/");

/** Giải đấu do ban tổ chức tạo, khách đăng ký đội theo mã nhóm (như TournamentResource của 365sport) */
export default async function TournamentsAdminPage({
  searchParams,
}: PageProps<"/admin/tournaments">) {
  const params = await searchParams;
  const search = one(params.search)?.trim() || undefined;
  const raw = one(params.status);
  const status = raw && raw in TOURNAMENT_STATUS ? (raw as TournamentStatus) : undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminTournament((api, token) =>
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
    return text ? `${routes.adminTournaments}?${text}` : routes.adminTournaments;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Giải đấu</h1>
          <p className="text-sm text-muted-foreground">
            Trưởng nhóm đăng ký đội vào giải, ban tổ chức duyệt đội, xếp trận và nhập kết quả.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={routes.adminTournaments} className="flex gap-2">
            <input
              name="search"
              defaultValue={search}
              placeholder="Tên giải, địa điểm"
              aria-label="Tìm giải"
              className="h-11 w-56 rounded-full border bg-background px-4 text-sm"
            />
            {status && <input type="hidden" name="status" value={status} />}
          </form>
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
          >
            <Link prefetch={false} href={routes.adminTournamentNew}>
              <Plus aria-hidden />
              Thêm giải
            </Link>
          </Button>
        </div>
      </section>

      <ListCard
        label="Danh sách giải đấu"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link({ status: undefined }), active: !status },
              ...Object.entries(TOURNAMENT_STATUS).map(([value, label]) => ({
                label,
                href: link({ status: value }),
                active: status === value,
              })),
            ]}
          />
        }
      >
        <TableHead cols={COLS} labels={["Giải", "Thời gian", "Đội", "Hạn đăng ký", "Trạng thái"]} />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có giải đấu nào.</EmptyRows>
        ) : (
          result.items.map((item) => (
            <TableRow key={item.id} cols={COLS} href={routes.adminTournament(item.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={item.title} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.location ?? "Chưa có địa điểm"}
                  </span>
                </span>
              </span>
              <span className="hidden text-sm md:block">
                {day(item.startDate)} - {day(item.endDate)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.approvedTeams}/{item.maxTeams}
              </span>
              <span className="hidden text-sm md:block">{day(item.registrationDeadline)}</span>
              <span>
                <StatusPill
                  tone={item.status === "open" || item.status === "ongoing" ? "good" : "neutral"}
                >
                  {TOURNAMENT_STATUS[item.status]}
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
