import { notFound } from "next/navigation";
import { env } from "@/config/env";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { MatchFacts } from "@/features/open-match/components/match-summary";
import { loadOpenMatch } from "@/features/open-match/load";
import { OPEN_MATCH_STATUS, SKILL_LABELS } from "@/types/open-match";

export const metadata: Metadata = {
  title: "Tìm bạn chơi",
  robots: { index: false, follow: false },
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const INPUT = "h-10 rounded-xl border bg-background px-3 text-sm";

/** Kèo đang mở của người chơi khác để xin ghép (như `GET /open-matches` của 365sport) */
export default function OpenMatchesPage({ searchParams }: PageProps<"/open-matches">) {
  // Tính năng kèo đang tắt: trang không tồn tại
  if (!env.openMatchEnabled) notFound();
  return (
    <PageFrame
      trail={[{ name: "Tìm bạn chơi", path: routes.openMatches }]}
      title="Tìm bạn chơi"
      description="Các kèo còn thiếu người. Vào kèo là giữ chỗ ngay; muốn mở kèo cho đơn của bạn, vào Tài khoản và chọn đơn đã thanh toán."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Matches searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function Matches({
  searchParams,
}: {
  searchParams: PageProps<"/open-matches">["searchParams"];
}) {
  const params = await searchParams;
  const date = one(params.date) || undefined;
  const skillLevel = one(params.skill) || undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadOpenMatch((api, token) =>
    api.list(token, {
      date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
      skillLevel: skillLevel && skillLevel in SKILL_LABELS ? skillLevel : undefined,
      page,
    }),
  );
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: number) => {
    const search = new URLSearchParams();
    if (date) search.set("date", date);
    if (skillLevel) search.set("skill", skillLevel);
    if (target > 1) search.set("page", String(target));
    const text = search.toString();
    return text ? `${routes.openMatches}?${text}` : routes.openMatches;
  };

  return (
    <div className="mt-8">
      <form className="flex flex-wrap items-end gap-3" action={routes.openMatches}>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Ngày chơi</span>
          <input type="date" name="date" defaultValue={date} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Trình độ của bạn</span>
          <select name="skill" defaultValue={skillLevel ?? ""} className={INPUT}>
            <option value="">Mọi trình độ</option>
            {Object.entries(SKILL_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" className="h-10 rounded-xl px-5">
          Lọc
        </Button>
      </form>

      {result.items.length === 0 ? (
        <p className="mt-8 text-muted-foreground">Chưa có kèo nào phù hợp.</p>
      ) : (
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {result.items.map((match) => (
            <li key={match.id} className="rounded-2xl border p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">Kèo của {match.hostName ?? "một người chơi"}</p>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  {OPEN_MATCH_STATUS[match.status].label}
                </span>
              </div>
              <MatchFacts match={match} />
              {match.note && <p className="mt-3 text-sm text-muted-foreground">{match.note}</p>}
              <Button asChild variant="outline" className="mt-4 rounded-xl">
                <Link prefetch={false} href={routes.openMatch(match.id)}>
                  Xem kèo
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Phân trang" className="mt-6 flex items-center gap-3 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link(result.page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link(result.page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
