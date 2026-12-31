import "server-only";
import type { Court } from "@/types/admin";
import { backendFetch } from "./client";

export type PortalBooking = {
  id: number;
  code: string;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  courtName: string;
  buyerName: string;
  buyerPhone: string;
  totalAmount: number;
  paidAmount: number;
  /** Đã hoàn cho khách / đang chờ hoàn (đơn bị huỷ có hoàn tiền) */
  refundedAmount: number;
  refundPendingAmount: number;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  noShow: boolean;
  slots: {
    unitId: number;
    unitName: string;
    date: string;
    startMinute: number;
    endMinute: number;
  }[];
};
export type PortalOverview = {
  date: string;
  courtCount: number;
  monthBookings: number;
  pendingBookings: number;
  monthRevenue: number;
  today: PortalBooking[];
};
export type PortalCourt = {
  id: number;
  name: string;
  slug: string;
  address: string | null;
  isActive: boolean;
  unitCount: number;
};
export type PortalCalendar = {
  date: string;
  units: {
    id: number;
    name: string;
    cells: { start: number; end: number; price: number; discount?: number; state: string }[];
  }[];
  bookings: {
    unitId: number;
    startMinute: number;
    endMinute: number;
    code: string;
    buyerName: string;
    status: string;
  }[];
};
export type PortalCourtInput = {
  name?: string;
  shortDescription?: string | null;
  description?: string | null;
  address?: string | null;
  isActive?: boolean;
  units?: unknown[];
};
export type PortalBookingInput = {
  courtId: number;
  slots: { unitId: number; date: string; startMinute: number; endMinute: number }[];
  buyer: { name: string; phone: string };
  note?: string;
  status: "confirmed" | "pending";
  paidAmount: number;
  paymentMethod: "cash" | "bank_transfer";
  services: [];
};
export type PortalBookingPreview = { total: number };
export type PortalBookingList = {
  items: PortalBooking[];
  total: number;
  page: number;
  limit: number;
};

const get = <T>(path: string, accessToken: string) =>
  backendFetch<T>(`/partner/portal/${path}`, { method: "GET", accessToken });

/** API khu đối tác của chủ sân; backend chỉ trả dữ liệu sân của đối tác đang đăng nhập */
export const partnerPortalApi = {
  overview: (token: string) => get<PortalOverview>("overview", token),
  courts: (token: string) => get<{ items: PortalCourt[] }>("courts", token),
  bookings: (token: string, query: URLSearchParams) =>
    get<PortalBookingList>(`bookings?${query}`, token),
  calendar: (token: string, courtId: number, date: string) =>
    get<PortalCalendar>(`calendar?courtId=${courtId}&date=${date}`, token),
  court: (token: string, id: number) => get<Court>(`courts/${id}`, token),
  updateCourt: (token: string, id: number, body: PortalCourtInput) =>
    backendFetch<Court>(`/partner/portal/courts/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  previewBooking: (token: string, body: PortalBookingInput) =>
    backendFetch<PortalBookingPreview>("/partner/portal/bookings/preview", {
      body,
      accessToken: token,
    }),
  createBooking: (token: string, body: PortalBookingInput) =>
    backendFetch<{ code: string }>("/partner/portal/bookings", { body, accessToken: token }),
  checkIn: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/partner/portal/bookings/${id}/check-in`, {
      body: {},
      accessToken: token,
    }),
  checkOut: (token: string, id: number) =>
    backendFetch<{ ok: true }>(`/partner/portal/bookings/${id}/check-out`, {
      body: {},
      accessToken: token,
    }),
};
