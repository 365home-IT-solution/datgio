import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { loadTournament } from "@/features/tournament/load";
import { tournamentStatusLabel } from "@/types/tournament";

export const metadata: Metadata = {
  title: "Giải đấu",
  description: "Các giải đấu thể thao đang mở đăng ký, đang diễn ra và đã kết thúc.",
};

const day = (text: string) => text.split("-").reverse().join("/");
const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Danh sách giải đấu công khai, giải đang mở đăng ký lên đầu (như `GET /tournaments` của 365sport) */
export default function TournamentsPage({ searchParams }: PageProps<"/tournaments">) {
  return (
    <PageFrame
      trail={[{ name: "Giải đấu", path: routes.tournaments }]}
      title="Giải đấu"
      description="Trưởng nhóm đăng ký đội vào giải, ban tổ chức duyệt rồi xếp lịch thi đấu."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Tournaments searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function Tournaments({
  searchParams,
}: {
  searchParams: PageProps<"/tournaments">["searchParams"];
}) {
  const params = await searchParams;
  const status = one(params.status);
  const page = Number(one(params.page)) || 1;
  const result = await loadTournament((api) =>
    api.list({
      status:
        status === "open" || status === "ongoing" || status === "finished" ? status : undefined,
      page,
    }),
  );
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: number) => {
    const search = new URLSearchParams();
    if (status) search.set("status", status);
    if (target > 1) search.set("page", String(target));
    const text = search.toString();
    return text ? `${routes.tournaments}?${text}` : routes.tournaments;
  };

  return (
    <div className="mt-8">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
        {[
          { value: undefined, label: "Tất cả" },
          { value: "open", label: "Đang mở đăng ký" },
          { value: "ongoing", label: "Đang diễn ra" },
          { value: "finished", label: "Đã kết thúc" },
        ].map((item) => (
          <Button
            key={item.label}
            asChild
            size="sm"
            variant={status === item.value || (!status && !item.value) ? "default" : "outline"}
            className="rounded-full"
          >
            <Link
              prefetch={false}
              href={item.value ? `${routes.tournaments}?status=${item.value}` : routes.tournaments}
            >
              {item.label}
            </Link>
          </Button>
        ))}
      </div>

      {result.items.length === 0 ? (
        <p className="mt-8 text-muted-foreground">Chưa có giải đấu nào.</p>
      ) : (
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {result.items.map((item) => (
            <li key={item.id} className="rounded-2xl border p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{item.title}</p>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  {tournamentStatusLabel(item)}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                {day(item.startDate)} - {day(item.endDate)}
                {item.location ? ` · ${item.location}` : ""}
              </p>
              <p className="mt-1 text-sm">
                {item.approvedTeams}/{item.maxTeams} đội ·{" "}
                {item.entryFee > 0 ? `Lệ phí ${money(item.entryFee)}` : "Miễn lệ phí"}
              </p>
              {item.prizeInfo && (
                <p className="mt-1 text-sm text-muted-foreground">Giải thưởng: {item.prizeInfo}</p>
              )}
              <Button asChild variant="outline" className="mt-4 rounded-xl">
                <Link prefetch={false} href={routes.tournament(item.id)}>
                  Xem giải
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
