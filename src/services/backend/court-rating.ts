import "server-only";
import { backendFetch } from "./client";

/** Đánh giá công khai của chi nhánh (API `GET /courts/:id/ratings`) */
export type CourtRatings = {
  summary: {
    average: number | null;
    total: number;
    distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  };
  items: {
    id: number;
    userName: string;
    star: number;
    comment: string | null;
    reply: string | null;
    repliedAt: string | null;
    createdAt: string;
  }[];
  page: number;
  pageSize: number;
};

export type MyRating = { id: number; star: number; comment: string | null } | null;

/** Chi nhánh khách đã lưu yêu thích (API `GET /court-wishlist`) */
export type WishlistItem = {
  courtId: number;
  slug: string;
  name: string;
  address: string | null;
  ratingScore: number | null;
  savedAt: string;
};

export const ratingApi = {
  list: (courtId: number, page: number) =>
    backendFetch<CourtRatings>(`/courts/${courtId}/ratings?page=${page}`, { method: "GET" }),
  mine: (accessToken: string, courtId: number) =>
    backendFetch<{ rating: MyRating }>(`/court-ratings/${courtId}/mine`, {
      method: "GET",
      accessToken,
    }),
  save: (accessToken: string, courtId: number, body: { star: number; comment: string | null }) =>
    backendFetch<{ created: boolean; rating: NonNullable<MyRating> }>(`/court-ratings/${courtId}`, {
      method: "PUT",
      body,
      accessToken,
    }),
  remove: (accessToken: string, courtId: number) =>
    backendFetch<{ ok: true }>(`/court-ratings/${courtId}`, { method: "DELETE", accessToken }),
  wishlistIds: (accessToken: string) =>
    backendFetch<{ ids: number[] }>("/court-wishlist/ids", { method: "GET", accessToken }),
  wishlist: (accessToken: string) =>
    backendFetch<{ items: WishlistItem[] }>("/court-wishlist", { method: "GET", accessToken }),
  toggleWishlist: (accessToken: string, courtId: number) =>
    backendFetch<{ wishlisted: boolean }>(`/court-wishlist/${courtId}/toggle`, {
      method: "POST",
      accessToken,
    }),
};
