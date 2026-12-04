"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  decideRegistration,
  removeTournamentMatch,
  saveTournamentMatch,
} from "@/features/tournament/actions";
import type { TournamentMatch, TournamentRegistration } from "@/types/tournament";

const INPUT = "h-10 min-w-0 rounded-xl border bg-background px-3 text-sm";
const REG_STATUS = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Bị từ chối" } as const;

type Outcome = { ok: boolean; message?: string };

function useRunner() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<Outcome>) => {
    setBusy(true);
    setError("");
    const result = await work().catch(() => null);
    setBusy(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message ?? "Không thực hiện được.");
      return false;
    }
    return true;
  };
  return { busy, error, run };
}

/** Đội đăng ký giải: duyệt hoặc từ chối, ghi nhận đã thu lệ phí (như RegistrationsRelationManager của 365sport) */
export function RegistrationsPanel({
  tournamentId,
  registrations,
}: {
  tournamentId: number;
  registrations: TournamentRegistration[];
}) {
  const { busy, error, run } = useRunner();

  return (
    <section aria-label="Đội đăng ký" className="rounded-3xl bg-background p-5 md:p-8">
      <h2 className="text-lg font-semibold">Đội đăng ký ({registrations.length})</h2>
      {registrations.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Chưa có đội nào đăng ký.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {registrations.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">{item.teamName}</span>
                <span className="block text-xs text-muted-foreground">
                  Mã {item.teamCode} · {item.leaderName ?? "Trưởng nhóm"} {item.leaderPhone ?? ""} ·{" "}
                  {REG_STATUS[item.status]}
                  {item.status === "approved"
                    ? item.feePaid
                      ? " · đã thu lệ phí"
                      : " · chưa thu lệ phí"
                    : ""}
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                {item.status !== "approved" && (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={busy}
                    onClick={() =>
                      void run(() => decideRegistration(tournamentId, item.id, "approved"))
                    }
                  >
                    Duyệt
                  </Button>
                )}
                {item.status !== "rejected" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    disabled={busy}
                    onClick={() =>
                      void run(() => decideRegistration(tournamentId, item.id, "rejected"))
                    }
                  >
                    Từ chối
                  </Button>
                )}
                {item.status === "approved" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        decideRegistration(tournamentId, item.id, "approved", !item.feePaid),
                      )
                    }
                  >
                    {item.feePaid ? "Bỏ ghi nhận lệ phí" : "Đã thu lệ phí"}
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

/** ISO → giá trị ô datetime-local theo giờ Việt Nam */
const toLocal = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString().slice(0, 16) : "";
const fromLocal = (text: string) => (text ? new Date(`${text}:00+07:00`).toISOString() : null);

/** Trận đấu: thêm trận giữa hai đội đã duyệt, sửa lịch, nhập tỉ số, xoá (như MatchesRelationManager của 365sport) */
export function MatchesPanel({
  tournamentId,
  teams,
  matches,
}: {
  tournamentId: number;
  teams: { id: number; name: string }[];
  matches: TournamentMatch[];
}) {
  const { busy, error, run } = useRunner();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const current = matches.find((match) => match.id === editing);
  const [teamA, setTeamA] = useState("");
  const [teamB, setTeamB] = useState("");
  const [round, setRound] = useState("");
  const [at, setAt] = useState("");
  const [venue, setVenue] = useState("");
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [confirm, setConfirm] = useState<number | null>(null);

  const open = (match: TournamentMatch | null) => {
    setEditing(match?.id ?? "new");
    setTeamA(match ? String(match.teamAId) : "");
    setTeamB(match ? String(match.teamBId) : "");
    setRound(match?.round ?? "");
    setAt(toLocal(match?.scheduledAt ?? null));
    setVenue(match?.venue ?? "");
    setScoreA(match?.scoreA === null || match?.scoreA === undefined ? "" : String(match.scoreA));
    setScoreB(match?.scoreB === null || match?.scoreB === undefined ? "" : String(match.scoreB));
  };

  const submit = async () => {
    const ok = await run(() =>
      saveTournamentMatch(tournamentId, current?.id ?? null, {
        teamAId: Number(teamA),
        teamBId: Number(teamB),
        round: round.trim() || null,
        scheduledAt: fromLocal(at),
        venue: venue.trim() || null,
        scoreA: scoreA.trim() === "" ? null : Number(scoreA),
        scoreB: scoreB.trim() === "" ? null : Number(scoreB),
      }),
    );
    if (ok) setEditing(null);
  };

  return (
    <section aria-label="Trận đấu" className="rounded-3xl bg-background p-5 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Trận đấu ({matches.length})</h2>
        <Button
          type="button"
          size="sm"
          className="rounded-xl"
          disabled={teams.length < 2}
          onClick={() => open(null)}
        >
          Thêm trận
        </Button>
      </div>
      {teams.length < 2 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Cần ít nhất hai đội đã duyệt để xếp trận.
        </p>
      )}

      {editing !== null && (
        <form
          className="mt-4 grid gap-3 rounded-2xl border p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <select
            className={INPUT}
            aria-label="Đội A"
            value={teamA}
            onChange={(e) => setTeamA(e.target.value)}
          >
            <option value="">Chọn đội A</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
          <select
            className={INPUT}
            aria-label="Đội B"
            value={teamB}
            onChange={(e) => setTeamB(e.target.value)}
          >
            <option value="">Chọn đội B</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
          <input
            className={INPUT}
            aria-label="Vòng đấu"
            placeholder="Vòng đấu (ví dụ Bán kết)"
            maxLength={50}
            value={round}
            onChange={(e) => setRound(e.target.value)}
          />
          <input
            className={INPUT}
            type="datetime-local"
            aria-label="Giờ thi đấu"
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
          <input
            className={INPUT}
            aria-label="Địa điểm"
            placeholder="Sân thi đấu"
            maxLength={255}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className={`${INPUT} w-full`}
              inputMode="numeric"
              aria-label="Tỉ số đội A"
              placeholder="Tỉ số A"
              value={scoreA}
              onChange={(e) => setScoreA(e.target.value)}
            />
            <input
              className={`${INPUT} w-full`}
              inputMode="numeric"
              aria-label="Tỉ số đội B"
              placeholder="Tỉ số B"
              value={scoreB}
              onChange={(e) => setScoreB(e.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">
            Nhập đủ tỉ số hai đội thì trận được tính là đã kết thúc và vào bảng xếp hạng.
          </p>
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" className="rounded-xl" disabled={busy || !teamA || !teamB}>
              Lưu trận
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setEditing(null)}
            >
              Đóng
            </Button>
          </div>
        </form>
      )}

      {matches.length > 0 && (
        <ul className="mt-4 divide-y">
          {matches.map((match) => (
            <li
              key={match.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">
                  {match.teamA}{" "}
                  {match.status === "finished" ? `${match.scoreA} - ${match.scoreB}` : "vs"}{" "}
                  {match.teamB}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {match.round ? `${match.round} · ` : ""}
                  {match.scheduledAt
                    ? new Intl.DateTimeFormat("vi-VN", {
                        dateStyle: "short",
                        timeStyle: "short",
                        timeZone: "Asia/Ho_Chi_Minh",
                      }).format(new Date(match.scheduledAt))
                    : "Chưa xếp giờ"}
                  {match.venue ? ` · ${match.venue}` : ""}
                </span>
              </span>
              <span className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => open(match)}
                >
                  Sửa
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={confirm === match.id ? "destructive" : "outline"}
                  className="rounded-xl"
                  disabled={busy}
                  onClick={() =>
                    confirm === match.id
                      ? void run(() => removeTournamentMatch(tournamentId, match.id)).then(() =>
                          setConfirm(null),
                        )
                      : setConfirm(match.id)
                  }
                >
                  {confirm === match.id ? "Xác nhận xoá" : "Xoá"}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
