import "server-only";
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
    cells: { start: number; end: number; state: string }[];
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
