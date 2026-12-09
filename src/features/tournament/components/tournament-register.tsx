"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cancelTournamentTeam, registerTournamentTeam } from "@/features/tournament/actions";

export type LedTeam = {
  code: string;
  name: string;
  status: "pending" | "approved" | "rejected" | null;
};

const STATUS: Record<"pending" | "approved" | "rejected", string> = {
  pending: "Chờ ban tổ chức duyệt",
  approved: "Đã được duyệt",
  rejected: "Bị từ chối",
};

/**
 * Đăng ký đội vào giải (như `POST /tournaments/{id}/register` của 365sport): chỉ trưởng nhóm đăng ký được cho nhóm của
 * mình; đăng ký đang chờ duyệt thì rút lại được.
 */
export function TournamentRegister({
  tournamentId,
  teams,
  canRegister,
  entryFee,
}: {
  tournamentId: number;
  teams: LedTeam[];
  canRegister: boolean;
  entryFee: number;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const run = async (key: string, work: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(key);
    setError("");
    const result = await work().catch(() => null);
    setBusy(null);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) setError(result.message ?? "Không thực hiện được.");
  };

  if (teams.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Bạn cần là trưởng nhóm của một nhóm đang hoạt động để đăng ký giải. Vào trang Đội nhóm để
        tạo nhóm.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {entryFee > 0 && (
        <p className="text-xs text-muted-foreground">
          Lệ phí {new Intl.NumberFormat("vi-VN").format(entryFee)} đ mỗi đội, thanh toán trực tiếp
          cho ban tổ chức sau khi đội được duyệt.
        </p>
      )}
      <ul className="divide-y rounded-2xl border">
        {teams.map((team) => (
          <li
            key={team.code}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <span>
              <span className="font-medium">{team.name}</span>
              {team.status && (
                <span className="block text-xs text-muted-foreground">{STATUS[team.status]}</span>
              )}
            </span>
            {team.status === null && canRegister && (
              <Button
                type="button"
                size="sm"
                className="rounded-xl"
                disabled={busy !== null}
                onClick={() =>
                  void run(team.code, () => registerTournamentTeam(tournamentId, team.code))
                }
              >
                {busy === team.code && <LoaderCircle aria-hidden className="animate-spin" />}
                Đăng ký đội
              </Button>
            )}
            {team.status === "pending" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-xl"
                disabled={busy !== null}
                onClick={() =>
                  void run(team.code, () => cancelTournamentTeam(tournamentId, team.code))
                }
              >
                Rút đăng ký
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
