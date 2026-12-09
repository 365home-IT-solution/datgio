"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { adminToken } from "@/features/admin/admin-api";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { BackendError } from "@/services/backend/client";
import { tournamentApi } from "@/services/backend/tournament";
import type { TournamentMatch, TournamentSummary } from "@/types/tournament";

export type TournamentResult<T = null> = { ok: true; data: T } | { ok: false; message: string };

const NEED_LOGIN = "Vui lòng đăng nhập tài khoản khách hàng.";
const INVALID = "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại.";
const id = z.number().int().positive();
const code = z.string().trim().length(8);

async function done<T>(work: () => Promise<T>): Promise<TournamentResult<T>> {
  try {
    const data = await work();
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: INVALID };
    throw error;
  }
}

async function customerToken() {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) throw new BackendError(401, "unauthorized", NEED_LOGIN);
  return token;
}

/** Trưởng nhóm đăng ký đội vào giải, chờ ban tổ chức duyệt */
export async function registerTournamentTeam(tournamentId: number, teamCode: string) {
  return done(async () =>
    tournamentApi.register(await customerToken(), id.parse(tournamentId), code.parse(teamCode)),
  );
}

export async function cancelTournamentTeam(tournamentId: number, teamCode: string) {
  return done(async () =>
    tournamentApi.cancel(await customerToken(), id.parse(tournamentId), code.parse(teamCode)),
  );
}

const optional = (max: number) => z.string().trim().max(max).nullable();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const tournamentInput = z.object({
  partnerId: z.string().uuid().nullable(),
  title: z.string().trim().min(2).max(150),
  description: optional(10_000),
  location: optional(255),
  banner: optional(500),
  startDate: day,
  endDate: day,
  registrationDeadline: day,
  maxTeams: z.number().int().min(2).max(256),
  entryFee: z.number().int().min(0).max(100_000_000),
  prizeInfo: optional(500),
  status: z.enum(["draft", "open", "ongoing", "finished", "cancelled"]),
});

export async function saveTournament(
  tournamentId: number | null,
  input: unknown,
): Promise<TournamentResult<TournamentSummary>> {
  const token = await adminToken();
  return done(async () => {
    const body = tournamentInput.parse(input);
    return tournamentApi.save(token, tournamentId === null ? null : id.parse(tournamentId), body);
  });
}

export async function removeTournament(tournamentId: number) {
  const token = await adminToken();
  return done(async () => tournamentApi.remove(token, id.parse(tournamentId)));
}

export async function decideRegistration(
  tournamentId: number,
  registrationId: number,
  decision: "approved" | "rejected",
  feePaid?: boolean,
) {
  const token = await adminToken();
  return done(async () =>
    tournamentApi.decide(token, id.parse(tournamentId), id.parse(registrationId), {
      decision: z.enum(["approved", "rejected"]).parse(decision),
      ...(feePaid === undefined ? {} : { feePaid: z.boolean().parse(feePaid) }),
    }),
  );
}

const matchInput = z.object({
  teamAId: id,
  teamBId: id,
  round: optional(50),
  scheduledAt: z.string().datetime({ offset: true }).nullable(),
  venue: optional(255),
  scoreA: z.number().int().min(0).max(999).nullable(),
  scoreB: z.number().int().min(0).max(999).nullable(),
});

export async function saveTournamentMatch(
  tournamentId: number,
  matchId: number | null,
  input: unknown,
): Promise<TournamentResult<TournamentMatch>> {
  const token = await adminToken();
  return done(async () =>
    tournamentApi.saveMatch(
      token,
      id.parse(tournamentId),
      matchId === null ? null : id.parse(matchId),
      matchInput.parse(input),
    ),
  );
}

export async function removeTournamentMatch(tournamentId: number, matchId: number) {
  const token = await adminToken();
  return done(async () =>
    tournamentApi.removeMatch(token, id.parse(tournamentId), id.parse(matchId)),
  );
}
