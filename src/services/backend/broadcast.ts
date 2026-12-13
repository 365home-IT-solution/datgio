import "server-only";
import type { Broadcast, BroadcastInput, BroadcastPage } from "@/types/broadcast";
import { backendFetch } from "./client";

/** Gọi API thông báo hàng loạt của backend (chỉ từ server, kèm token admin) */
export const broadcastApi = {
  list: (token: string, params: { status?: string; page?: number } = {}) => {
    const search = new URLSearchParams();
    if (params.status) search.set("status", params.status);
    if (params.page && params.page > 1) search.set("page", String(params.page));
    const text = search.toString();
    return backendFetch<BroadcastPage>(`/admin/broadcasts${text ? `?${text}` : ""}`, {
      method: "GET",
      accessToken: token,
    });
  },
  create: (token: string, body: BroadcastInput) =>
    backendFetch<Broadcast>("/admin/broadcasts", { method: "POST", body, accessToken: token }),
  createForBookings: (token: string, body: { bookingIds: number[]; title: string; body: string }) =>
    backendFetch<Broadcast>("/admin/broadcasts/from-bookings", {
      method: "POST",
      body,
      accessToken: token,
    }),
  cancel: (token: string, id: number) =>
    backendFetch<Broadcast>(`/admin/broadcasts/${id}/cancel`, {
      method: "POST",
      accessToken: token,
    }),
};
