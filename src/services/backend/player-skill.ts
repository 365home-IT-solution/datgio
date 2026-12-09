import "server-only";
import type {
  AdminSkill,
  AdminSkillPage,
  MySkills,
  PlayerSkill,
  SkillHistoryItem,
} from "@/types/player-skill";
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

/** Gọi API trình độ người chơi của backend (chỉ từ server, kèm token) */
export const playerSkillApi = {
  mine: (token: string) => get<MySkills>("/player-skills", token),
  history: (token: string) => get<{ items: SkillHistoryItem[] }>("/player-skills/history", token),
  declare: (token: string, sport: string, body: { level: string; note: string | null }) =>
    backendFetch<PlayerSkill>(`/player-skills/${encodeURIComponent(sport)}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  remove: (token: string, sport: string) =>
    backendFetch<{ ok: true }>(`/player-skills/${encodeURIComponent(sport)}`, {
      method: "DELETE",
      accessToken: token,
    }),
  requestAssessment: (token: string, sport: string) =>
    backendFetch<PlayerSkill>(`/player-skills/${encodeURIComponent(sport)}/request-assessment`, {
      method: "POST",
      accessToken: token,
    }),

  adminList: (
    token: string,
    params: {
      search?: string;
      sportType?: string;
      level?: string;
      source?: string;
      requested?: "1";
      page?: number;
    },
  ) => get<AdminSkillPage>(`/admin/player-skills${query(params)}`, token),
  adminGet: (token: string, id: number) => get<AdminSkill>(`/admin/player-skills/${id}`, token),
  adminHistory: (token: string, id: number) =>
    get<{ items: SkillHistoryItem[] }>(`/admin/player-skills/${id}/history`, token),
  adminCreate: (
    token: string,
    body: { customerId: string; sportType: string; level: string; note: string | null },
  ) =>
    backendFetch<AdminSkill>("/admin/player-skills", { method: "POST", body, accessToken: token }),
  adminUpdate: (token: string, id: number, body: { level: string; note: string | null }) =>
    backendFetch<AdminSkill>(`/admin/player-skills/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  adminRemove: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/admin/player-skills/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
};
