import "server-only";
import type {
  AdminTeamDetail,
  AdminTeamPage,
  TeamDetail,
  TeamMessage,
  TeamPendingItem,
  TeamPreview,
  TeamShare,
  TeamSummary,
} from "@/types/team";
import { backendFetch } from "./client";

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

const get = <T>(path: string, accessToken: string) =>
  backendFetch<T>(path, { method: "GET", accessToken });
const send = <T>(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  accessToken: string,
  body?: unknown,
) => backendFetch<T>(path, { method, body, accessToken });

/** Gọi API đội nhóm của backend (chỉ từ server, kèm token) */
export const teamApi = {
  preview: (code: string) =>
    backendFetch<TeamPreview>(`/public/teams/${encodeURIComponent(code)}`, { method: "GET" }),
  mine: (token: string) => get<{ items: TeamSummary[] }>("/teams", token),
  requests: (token: string) => get<{ items: TeamPendingItem[] }>("/teams/requests", token),
  invitations: (token: string) => get<{ items: TeamPendingItem[] }>("/teams/invitations", token),
  create: (token: string, body: { name: string; description: string | null }) =>
    send<TeamSummary>("POST", "/teams", token, body),
  get: (token: string, code: string) => get<TeamDetail>(`/teams/${code}`, token),
  update: (token: string, code: string, body: { name?: string; description?: string | null }) =>
    send<TeamSummary>("PUT", `/teams/${code}`, token, body),
  share: (token: string, code: string) => get<TeamShare>(`/teams/${code}/share`, token),
  join: (token: string, code: string) =>
    send<{ status: string }>("POST", `/teams/${code}/join`, token),
  cancelRequest: (token: string, code: string) =>
    send<{ ok: true }>("DELETE", `/teams/${code}/join`, token),
  respond: (token: string, code: string, decision: "accept" | "decline") =>
    send<{ status: string }>("POST", `/teams/${code}/respond`, token, { decision }),
  invite: (token: string, code: string, phone: string) =>
    send<{ status: string }>("POST", `/teams/${code}/invite`, token, { phone }),
  decide: (token: string, code: string, memberId: number, decision: "approved" | "rejected") =>
    send<{ status: string }>("POST", `/teams/${code}/members/${memberId}/decide`, token, {
      decision,
    }),
  removeMember: (token: string, code: string, memberId: number) =>
    send<{ ok: true }>("DELETE", `/teams/${code}/members/${memberId}`, token),
  leave: (token: string, code: string) => send<{ ok: true }>("POST", `/teams/${code}/leave`, token),
  disband: (token: string, code: string) =>
    send<{ ok: true }>("POST", `/teams/${code}/disband`, token),
  messages: (token: string, code: string, params: { afterId?: number; beforeId?: number } = {}) =>
    get<{ items: TeamMessage[] }>(`/teams/${code}/messages${query(params)}`, token),
  sendMessage: (token: string, code: string, body: string) =>
    send<TeamMessage>("POST", `/teams/${code}/messages`, token, { body }),

  adminList: (token: string, params: { search?: string; status?: string; page?: number }) =>
    get<AdminTeamPage>(`/admin/teams${query(params)}`, token),
  adminGet: (token: string, id: number) => get<AdminTeamDetail>(`/admin/teams/${id}`, token),
};
