import "server-only";
import type { AppNotice, AppNoticeInput, AppNoticePage } from "@/types/app-notice";
import { backendFetch } from "./client";

/** Gọi API thông báo nội dung vào ứng dụng của backend (chỉ từ server, kèm token admin) */
export const appNoticeApi = {
  list: (token: string, params: { q?: string; page?: number } = {}) => {
    const search = new URLSearchParams();
    if (params.q) search.set("q", params.q);
    if (params.page && params.page > 1) search.set("page", String(params.page));
    const text = search.toString();
    return backendFetch<AppNoticePage>(`/admin/app-notices${text ? `?${text}` : ""}`, {
      method: "GET",
      accessToken: token,
    });
  },
  create: (token: string, body: AppNoticeInput) =>
    backendFetch<AppNotice>("/admin/app-notices", { method: "POST", body, accessToken: token }),
  update: (token: string, id: number, body: AppNoticeInput) =>
    backendFetch<AppNotice>(`/admin/app-notices/${id}`, {
      method: "PUT",
      body,
      accessToken: token,
    }),
  remove: (token: string, id: number) =>
    backendFetch<{ id: number }>(`/admin/app-notices/${id}`, {
      method: "DELETE",
      accessToken: token,
    }),
};
