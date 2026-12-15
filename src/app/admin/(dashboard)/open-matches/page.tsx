import { notFound } from "next/navigation";
import { env } from "@/config/env";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { formatDay, formatRange } from "@/features/admin/court-booking";
import {
  EmptyRows,
  ListCard,
  StageStrip,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { loadAdminOpenMatch } from "@/features/open-match/load";
import { OPEN_MATCH_STATUS, type OpenMatchStatus } from "@/types/open-match";

export const metadata: Metadata = { title: "Tìm bạn chơi" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_6rem_8rem]";
const STATUSES = Object.keys(OPEN_MATCH_STATUS) as OpenMatchStatus[];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Kèo "Tìm bạn chơi" do khách tự mở (như OpenMatchResource của 365sport): admin chỉ xem và huỷ khi cần can thiệp */
export default async function OpenMatchesPage({ searchParams }: PageProps<"/admin/open-matches">) {
  // Tính năng kèo đang tắt: trang không tồn tại
  if (!env.openMatchEnabled) notFound();
  const params = await searchParams;
  const raw = one(params.status);
  const status = STATUSES.find((item) => item === raw);
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminOpenMatch((api, token) => api.adminList(token, { status, page }));
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (next?: OpenMatchStatus, target = 1) => {
    const search = new URLSearchParams();
    if (next) search.set("status", next);
    if (target > 1) search.set("page", String(target));
    const text = search.toString();
    return text ? `${routes.adminOpenMatches}?${text}` : routes.adminOpenMatches;
  };
  const all = Object.values(result.counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Tìm bạn chơi</h1>
        <p className="text-sm text-muted-foreground">
          Kèo do khách tự mở để ghép thêm người. Admin chỉ xem và huỷ khi cần can thiệp (khiếu nại,
          spam).
        </p>
      </section>

      <StageStrip
        tiles={[
          { label: "Tất cả", value: all, href: link(), active: !status },
          ...STATUSES.map((item) => ({
            label: OPEN_MATCH_STATUS[item].label,
            value: result.counts[item] ?? 0,
            href: link(item),
            active: status === item,
          })),
        ]}
      />

      <ListCard label="Danh sách kèo">
        <TableHead cols={COLS} labels={["Chủ kèo", "Sân", "Thời gian", "Đã ghép", "Trạng thái"]} />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có kèo nào.</EmptyRows>
        ) : (
          result.items.map((match) => (
            <TableRow key={match.id} cols={COLS} href={routes.adminOpenMatch(match.id)}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{match.hostName ?? "-"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {match.hostPhone ?? ""}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{match.courtName ?? "-"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {match.unitName ?? ""}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{formatDay(match.playDate)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatRange(match.startMinute, match.endMinute)}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {match.playersJoined}/{match.playersNeeded}
              </span>
              <span>
                <StatusPill tone={OPEN_MATCH_STATUS[match.status].tone}>
                  {OPEN_MATCH_STATUS[match.status].label}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link(status, result.page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link(status, result.page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
