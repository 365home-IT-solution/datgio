import "server-only";
import type {
  OpenMatchAdminPage,
  OpenMatchDetail,
  OpenMatchInput,
  OpenMatchPage,
  OpenMatchStatus,
} from "@/types/open-match";
import { backendFetch } from "./client";

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

/** Gọi API "Tìm bạn chơi" của backend (chỉ từ server, kèm token) */
export const openMatchApi = {
  status: (token: string) =>
    backendFetch<{ enabled: boolean }>("/open-matches/status", {
      method: "GET",
      accessToken: token,
    }),
  list: (
    token: string,
    params: {
      courtId?: number;
      unitId?: number;
      date?: string;
      skillLevel?: string;
      page?: number;
    },
  ) =>
    backendFetch<OpenMatchPage>(`/open-matches${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  get: (token: string, id: number) =>
    backendFetch<OpenMatchDetail>(`/open-matches/${id}`, { method: "GET", accessToken: token }),
  create: (token: string, body: OpenMatchInput) =>
    backendFetch<OpenMatchDetail>("/open-matches", { method: "POST", body, accessToken: token }),
  join: (token: string, id: number) =>
    backendFetch<OpenMatchDetail>(`/open-matches/${id}/join`, {
      method: "POST",
      accessToken: token,
    }),
  leave: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/open-matches/${id}/leave`, { method: "POST", accessToken: token }),
  cancel: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/open-matches/${id}`, { method: "DELETE", accessToken: token }),

  adminList: (token: string, params: { status?: OpenMatchStatus; page?: number }) =>
    backendFetch<OpenMatchAdminPage>(`/admin/open-matches${query(params)}`, {
      method: "GET",
      accessToken: token,
    }),
  adminGet: (token: string, id: number) =>
    backendFetch<OpenMatchDetail>(`/admin/open-matches/${id}`, {
      method: "GET",
      accessToken: token,
    }),
  adminCancel: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/open-matches/${id}/cancel`, {
      method: "POST",
      accessToken: token,
    }),
};
