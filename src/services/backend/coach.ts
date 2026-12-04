import "server-only";
import type { AdminCoach, Coach, CoachInput } from "@/types/coach";
import { backendFetch } from "./client";

const BASE = "/admin/coaches";

/** Gọi API huấn luyện viên của backend (chỉ từ server) */
export const coachApi = {
  list: (token: string, params: { courtId?: number; search?: string; active?: "1" | "0" } = {}) => {
    const search = new URLSearchParams();
    if (params.courtId) search.set("courtId", String(params.courtId));
    if (params.search) search.set("search", params.search);
    if (params.active) search.set("active", params.active);
    const text = search.toString();
    return backendFetch<{ items: AdminCoach[] }>(`${BASE}${text ? `?${text}` : ""}`, {
      method: "GET",
      accessToken: token,
    });
  },
  get: (token: string, id: number) =>
    backendFetch<Coach>(`${BASE}/${id}`, { method: "GET", accessToken: token }),
  save: (token: string, id: number | null, body: CoachInput) =>
    backendFetch<Coach>(id === null ? BASE : `${BASE}/${id}`, {
      method: id === null ? "POST" : "PUT",
      body,
      accessToken: token,
    }),
  remove: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`${BASE}/${id}`, { method: "DELETE", accessToken: token }),
  /** HLV đang hoạt động của chi nhánh, bỏ HLV bận ở các khung giờ (công khai, không cần token) */
  forCourt: (courtId: number, slots: string) =>
    backendFetch<{ items: Coach[] }>(
      `/coaches?courtId=${courtId}${slots ? `&slots=${encodeURIComponent(slots)}` : ""}`,
      { method: "GET" },
    ),
};
