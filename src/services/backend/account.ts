import "server-only";
import type { CourtBooking } from "@/types/admin";
import { backendFetch } from "./client";

/** Đơn đặt sân của khách đang đăng nhập (API `GET /court-bookings`) */
export type MyCourtBookings = { items: CourtBooking[]; total: number; page: number; limit: number };

/** Gói nhiều buổi của tôi (API `GET /court-my-packages`) và gói đang bán (`GET /court-packages`) */
export type MyPackage = {
  id: number;
  courtName: string;
  name: string;
  sessionsTotal: number;
  sessionsRemaining: number;
  expiresAt: string | null;
  valid: boolean;
};
export type PlanOnSale = {
  id: number;
  courtId: number;
  courtName: string;
  name: string;
  sessionsCount: number;
  price: number;
  validityDays: number | null;
};

/** Yêu cầu hoá đơn VAT của tôi (API `GET /court-invoices`) */
export type MyInvoice = {
  bookingCode: string;
  companyName: string;
  taxCode: string;
  status: "pending" | "issued" | "rejected";
  invoiceNumber: string | null;
  invoiceFile: string | null;
  rejectReason: string | null;
};

/** Đăng ký chờ khung giờ (API `GET /court-waitlist`) và thông báo (`GET /court-notifications`) */
export type MyWaitlist = {
  id: number;
  court: string;
  unit: string;
  date: string;
  startMinute: number;
  endMinute: number;
};
export type MyNotification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  bookingCode: string | null;
  createdAt: string;
  read: boolean;
};

const get = <T>(path: string, accessToken?: string) =>
  backendFetch<T>(path, { method: "GET", ...(accessToken ? { accessToken } : {}) });

export const accountApi = {
  courtBookings: (accessToken: string, page = 1, limit = 20) =>
    get<MyCourtBookings>(`/court-bookings?page=${page}&limit=${limit}`, accessToken),
  packages: (accessToken: string) => get<{ items: MyPackage[] }>("/court-my-packages", accessToken),
  plansOnSale: () => get<{ items: PlanOnSale[] }>("/court-packages"),
  invoices: (accessToken: string) => get<{ items: MyInvoice[] }>("/court-invoices", accessToken),
  requestInvoice: (
    accessToken: string,
    code: string,
    body: {
      companyName: string;
      taxCode: string;
      address: string;
      email: string;
      note?: string | null;
    },
  ) =>
    backendFetch<MyInvoice>(`/court-bookings/${encodeURIComponent(code)}/invoice`, {
      body,
      accessToken,
    }),
  waitlist: (accessToken: string) => get<{ items: MyWaitlist[] }>("/court-waitlist", accessToken),
  removeWaitlist: (accessToken: string, id: number) =>
    backendFetch<{ id: number }>(`/court-waitlist/${id}`, { method: "DELETE", accessToken }),
  notifications: (accessToken: string) =>
    get<{ items: MyNotification[]; unread: number }>("/court-notifications", accessToken),
  readNotifications: (accessToken: string) =>
    backendFetch<{ updated: number }>("/court-notifications/read-all", { accessToken }),
};
