import "server-only";
import type { CourtBooking } from "@/types/admin";
import { backendFetch } from "./client";

/** Đơn đặt sân của khách đang đăng nhập (API `GET /court-bookings`) */
export type MyCourtBookings = { items: CourtBooking[]; total: number; page: number; limit: number };

export const accountApi = {
  courtBookings: (accessToken: string, page = 1, limit = 20) =>
    backendFetch<MyCourtBookings>(`/court-bookings?page=${page}&limit=${limit}`, {
      method: "GET",
      accessToken,
    }),
};
