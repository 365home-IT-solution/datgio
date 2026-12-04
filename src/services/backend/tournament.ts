import "server-only";
import type {
  MatchInput,
  MyTournament,
  TournamentDetail,
  TournamentInput,
  TournamentMatch,
  TournamentPage,
  TournamentRegistration,
  TournamentSummary,
} from "@/types/tournament";
import { backendFetch } from "./client";

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

const get = <T>(path: string, accessToken?: string) =>
  backendFetch<T>(path, { method: "GET", ...(accessToken ? { accessToken } : {}) });
const send = <T>(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  accessToken: string,
  body?: unknown,
) => backendFetch<T>(path, { method, body, accessToken });

const ADMIN = "/admin/tournaments";

/** Gọi API giải đấu của backend (chỉ từ server) */
export const tournamentApi = {
  list: (params: { status?: string; page?: number }) =>
    get<TournamentPage>(`/tournaments${query(params)}`),
  get: (id: number) => get<TournamentDetail>(`/tournaments/${id}`),
  mine: (token: string) => get<{ items: MyTournament[] }>("/my-tournaments", token),
  register: (token: string, id: number, teamCode: string) =>
    send<{ status: string; entryFee: number }>("POST", `/tournaments/${id}/register`, token, {
      teamCode,
    }),
  cancel: (token: string, id: number, teamCode: string) =>
    send<{ ok: true }>("DELETE", `/tournaments/${id}/register/${teamCode}`, token),

  adminList: (token: string, params: { search?: string; status?: string; page?: number }) =>
    get<TournamentPage>(`${ADMIN}${query(params)}`, token),
  adminGet: (token: string, id: number) => get<TournamentDetail>(`${ADMIN}/${id}`, token),
  save: (token: string, id: number | null, body: TournamentInput) =>
    send<TournamentSummary>(
      id === null ? "POST" : "PUT",
      id === null ? ADMIN : `${ADMIN}/${id}`,
      token,
      body,
    ),
  remove: (token: string, id: number) => send<{ ok: true }>("DELETE", `${ADMIN}/${id}`, token),
  registrations: (token: string, id: number) =>
    get<{ items: TournamentRegistration[] }>(`${ADMIN}/${id}/registrations`, token),
  decide: (
    token: string,
    id: number,
    registrationId: number,
    body: { decision: "approved" | "rejected"; feePaid?: boolean },
  ) =>
    send<{ id: number; status: string; feePaid: boolean }>(
      "POST",
      `${ADMIN}/${id}/registrations/${registrationId}/decide`,
      token,
      body,
    ),
  matches: (token: string, id: number) =>
    get<{ items: TournamentMatch[] }>(`${ADMIN}/${id}/matches`, token),
  saveMatch: (token: string, id: number, matchId: number | null, body: MatchInput) =>
    send<TournamentMatch>(
      matchId === null ? "POST" : "PUT",
      matchId === null ? `${ADMIN}/${id}/matches` : `${ADMIN}/${id}/matches/${matchId}`,
      token,
      body,
    ),
  removeMatch: (token: string, id: number, matchId: number) =>
    send<{ ok: true }>("DELETE", `${ADMIN}/${id}/matches/${matchId}`, token),
};
