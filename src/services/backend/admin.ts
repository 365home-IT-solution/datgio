import "server-only";
import type {
  Amenity,
  AmenityInput,
  Branch,
  BranchInput,
  Room,
  RoomInput,
  RoomList,
  RevenueOverview,
  CustomerHit,
  OrderDetail,
  OrderInput,
  OrderPatch,
  RoomCalendar,
  ServiceOption,
  OrderList,
  RoomStats,
  TodayOverview,
  RoomType,
  RoomTypeInput,
  MediaFilter,
  MediaImage,
  MediaPage,
  MediaUsage,
} from "@/types/admin";
import type { RevenueRangeKey } from "@/features/admin/revenue-range";
import { backendFetch } from "./client";

export type RoomQuery = {
  q?: string;
  branchId?: number;
  status?: "active" | "hidden";
  page?: number;
  limit?: number;
};

export type MediaQuery = {
  q?: string;
  folder?: string;
  status?: MediaFilter;
  page?: number;
  limit?: number;
};

export type MediaMetaInput = {
  altText: string | null;
  title: string | null;
  caption: string | null;
};

const query = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

/**
 * API quản trị phòng của backend (`backend/src/rooms/rooms.controller.ts`), chỉ tài khoản admin.
 * Mỗi hàm nhận access token lấy từ `getBackendAccessToken()`.
 */
export const adminApi = {
  roomTypes: (token: string) =>
    backendFetch<RoomType[]>("/admin/room-types", { method: "GET", accessToken: token }),
  createRoomType: (token: string, body: RoomTypeInput) =>
    backendFetch<RoomType>("/admin/room-types", { body, accessToken: token }),
  updateRoomType: (token: string, id: number, body: Partial<RoomTypeInput>) =>
    backendFetch<RoomType>(`/admin/room-types/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  amenities: (token: string) =>
    backendFetch<Amenity[]>("/admin/amenities", { method: "GET", accessToken: token }),
  createAmenity: (token: string, body: AmenityInput) =>
    backendFetch<Amenity>("/admin/amenities", { body, accessToken: token }),
  updateAmenity: (token: string, id: number, body: Partial<AmenityInput>) =>
    backendFetch<Amenity>(`/admin/amenities/${id}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),

  branches: (token: string) =>
    backendFetch<Branch[]>("/admin/branches", { method: "GET", accessToken: token }),
  branch: (token: string, id: number) =>
    backendFetch<Branch>(`/admin/branches/${id}`, { method: "GET", accessToken: token }),
  createBranch: (token: string, body: BranchInput) =>
    backendFetch<Branch>("/admin/branches", { body, accessToken: token }),
  updateBranch: (token: string, id: number, body: Partial<BranchInput>) =>
    backendFetch<Branch>(`/admin/branches/${id}`, { method: "PATCH", body, accessToken: token }),

  rooms: (token: string, params: RoomQuery = {}) =>
    backendFetch<RoomList>(`/admin/rooms${query(params)}`, { method: "GET", accessToken: token }),
  /** Thư viện ảnh (`backend/src/media/media.controller.ts`) */
  mediaList: (token: string, params: MediaQuery = {}) =>
    backendFetch<MediaPage>(`/media${query(params)}`, { method: "GET", accessToken: token }),
  mediaUsage: (token: string, id: number) =>
    backendFetch<{ items: MediaUsage[] }>(`/media/${id}/usage`, {
      method: "GET",
      accessToken: token,
    }),
  updateMedia: (token: string, id: number, body: MediaMetaInput) =>
    backendFetch<MediaImage>(`/media/${id}`, { method: "PATCH", body, accessToken: token }),
  deleteMedia: (token: string, id: number) =>
    backendFetch<null>(`/media/${id}`, { method: "DELETE", accessToken: token }),
  roomStats: (token: string) =>
    backendFetch<RoomStats>("/admin/rooms/stats", { method: "GET", accessToken: token }),
  orders: (
    token: string,
    params: {
      stage?: string;
      q?: string;
      branchId?: number;
      payment?: string;
      page?: number;
      limit?: number;
    } = {},
  ) =>
    backendFetch<OrderList>(`/admin/orders${query(params)}`, { method: "GET", accessToken: token }),
  createOrder: (token: string, body: OrderInput) =>
    backendFetch<{ id: string; orderCode: string }>("/admin/orders", { body, accessToken: token }),
  services: (token: string, branchId?: number) =>
    backendFetch<ServiceOption[]>(`/admin/services${query({ branchId })}`, {
      method: "GET",
      accessToken: token,
    }),
  roomCalendar: (token: string, id: string, days = 14) =>
    backendFetch<RoomCalendar>(
      `/admin/rooms/${encodeURIComponent(id)}/calendar${query({ days })}`,
      {
        method: "GET",
        accessToken: token,
      },
    ),
  customers: (token: string, q: string) =>
    backendFetch<CustomerHit[]>(`/admin/customers${query({ q })}`, {
      method: "GET",
      accessToken: token,
    }),
  order: (token: string, id: string) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`, {
      method: "GET",
      accessToken: token,
    }),
  updateOrder: (token: string, id: string, body: OrderPatch) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
  cancelOrder: (token: string, id: string) =>
    backendFetch<OrderDetail>(`/admin/orders/${encodeURIComponent(id)}/cancel`, {
      accessToken: token,
    }),
  today: (token: string) =>
    backendFetch<TodayOverview>("/admin/today", { method: "GET", accessToken: token }),
  revenue: (token: string, range: RevenueRangeKey) =>
    backendFetch<RevenueOverview>(`/admin/revenue?range=${range}`, {
      method: "GET",
      accessToken: token,
    }),
  room: (token: string, id: string) =>
    backendFetch<Room>(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: "GET",
      accessToken: token,
    }),
  createRoom: (token: string, body: RoomInput) =>
    backendFetch<Room>("/admin/rooms", { body, accessToken: token }),
  updateRoom: (token: string, id: string, body: Partial<RoomInput>) =>
    backendFetch<Room>(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      accessToken: token,
    }),
};
