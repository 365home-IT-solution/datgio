import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { idParam } from "@/features/warehouse/load";
import {
  TournamentRegister,
  type LedTeam,
} from "@/features/tournament/components/tournament-register";
import { customerTokenOrNull, loadTournament } from "@/features/tournament/load";
import { teamApi } from "@/services/backend/team";
import { tournamentApi } from "@/services/backend/tournament";
import { tournamentStatusLabel } from "@/types/tournament";

export const metadata: Metadata = { title: "Giải đấu" };

const day = (text: string) => text.split("-").reverse().join("/");
const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(iso))
    : "Chưa xếp giờ";

/** Chi tiết giải: thông tin, đội đã duyệt, lịch và kết quả, bảng xếp hạng, đăng ký đội */
export default function TournamentPage({ params }: PageProps<"/tournaments/[id]">) {
  return (
    <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
      <Tournament params={params} />
    </Suspense>
  );
}

async function Tournament({ params }: { params: PageProps<"/tournaments/[id]">["params"] }) {
  const id = idParam((await params).id);
  const tournament = await loadTournament((api) => api.get(id));
  const token = await customerTokenOrNull();

  let ledTeams: LedTeam[] | null = null;
  if (token) {
    const [mine, registrations] = await Promise.all([
      teamApi.mine(token).catch(() => null),
      tournamentApi.mine(token).catch(() => null),
    ]);
    if (mine && registrations) {
      const mineHere = new Map(
        registrations.items
          .filter((item) => item.tournamentId === id && item.teamCode)
          .map((item) => [item.teamCode as string, item.status]),
      );
      ledTeams = mine.items
        .filter((team) => team.isLeader)
        .map((team) => ({
          code: team.code,
          name: team.name,
          status: mineHere.get(team.code) ?? null,
        }));
    }
  }

  return (
    <PageFrame
      trail={[
        { name: "Giải đấu", path: routes.tournaments },
        { name: tournament.title, path: routes.tournament(tournament.id) },
      ]}
      title={tournament.title}
      description={`${tournamentStatusLabel(tournament)} · ${day(tournament.startDate)} - ${day(tournament.endDate)}${tournament.location ? ` · ${tournament.location}` : ""}`}
    >
      <div className="mt-8 flex flex-col gap-8">
        <section className="grid gap-2 rounded-2xl border p-5 text-sm">
          <p>
            Đội tham gia: {tournament.approvedTeams}/{tournament.maxTeams} · Hạn đăng ký{" "}
            {day(tournament.registrationDeadline)}
          </p>
          <p>
            {tournament.entryFee > 0
              ? `Lệ phí ${money(tournament.entryFee)} mỗi đội`
              : "Miễn lệ phí"}
          </p>
          {tournament.prizeInfo && <p>Giải thưởng: {tournament.prizeInfo}</p>}
          {tournament.description && (
            <p className="whitespace-pre-line text-muted-foreground">{tournament.description}</p>
          )}
        </section>

        <section aria-labelledby="register">
          <h2 id="register" className="text-xl font-semibold">
            Đăng ký đội
          </h2>
          <div className="mt-3">
            {token && ledTeams ? (
              <TournamentRegister
                tournamentId={tournament.id}
                teams={ledTeams}
                canRegister={tournament.canRegister}
                entryFee={tournament.entryFee}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                <Link prefetch={false} href={routes.login} className="underline">
                  Đăng nhập
                </Link>{" "}
                bằng tài khoản trưởng nhóm để đăng ký đội.
              </p>
            )}
            {!tournament.canRegister && (
              <p className="mt-2 text-sm text-muted-foreground">
                Giải hiện không nhận đăng ký (đã đóng, quá hạn hoặc đủ đội).
              </p>
            )}
            <Button asChild variant="outline" size="sm" className="mt-3 rounded-xl">
              <Link prefetch={false} href={routes.teams}>
                Quản lý đội nhóm
              </Link>
            </Button>
          </div>
        </section>

        <section aria-labelledby="teams">
          <h2 id="teams" className="text-xl font-semibold">
            Đội tham gia
          </h2>
          {(tournament.teams ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Chưa có đội nào được duyệt.</p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {tournament.teams?.map((team) => (
                <li key={team.teamId} className="rounded-full border px-3 py-1 text-sm">
                  {team.name}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="matches">
          <h2 id="matches" className="text-xl font-semibold">
            Lịch thi đấu và kết quả
          </h2>
          {(tournament.matches ?? []).length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Chưa xếp trận nào.</p>
          ) : (
            <ul className="mt-3 divide-y rounded-2xl border">
              {tournament.matches?.map((match) => (
                <li
                  key={match.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">
                      {match.teamA}{" "}
                      {match.status === "finished" ? `${match.scoreA} - ${match.scoreB}` : "vs"}{" "}
                      {match.teamB}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {match.round ? `${match.round} · ` : ""}
                      {when(match.scheduledAt)}
                      {match.venue ? ` · ${match.venue}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {tournament.standings.length > 0 && (
          <section aria-labelledby="standings">
            <h2 id="standings" className="text-xl font-semibold">
              Bảng xếp hạng
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-lg text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-normal">Đội</th>
                    <th className="py-2 pr-3 text-right font-normal">Trận</th>
                    <th className="py-2 pr-3 text-right font-normal">Thắng</th>
                    <th className="py-2 pr-3 text-right font-normal">Hoà</th>
                    <th className="py-2 pr-3 text-right font-normal">Thua</th>
                    <th className="py-2 pr-3 text-right font-normal">Hiệu số</th>
                    <th className="py-2 text-right font-normal">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {tournament.standings.map((row) => (
                    <tr key={row.teamId} className="border-t">
                      <td className="py-2 pr-3 font-medium">{row.teamName}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.played}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.won}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.drawn}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.lost}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.goalDiff}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </PageFrame>
  );
}
