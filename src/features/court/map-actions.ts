"use server";

import { z } from "zod";
import { BackendError, backendFetch } from "@/services/backend/client";
import { getPublicCourt, type PublicCourtDetail } from "@/services/backend/catalog";
import { courtBookingApi, type CourtAvailability } from "@/services/backend/court-booking-public";
import { ratingApi } from "@/services/backend/court-rating";

export type MapCourtDetail = {
  detail: PublicCourtDetail;
  rating: { average: number | null; total: number };
  /** Lưới giờ hôm nay; null khi chưa tải được */
  today: CourtAvailability | null;
};

const todayVietnam = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

/** Thông tin sân cho ngăn chi tiết của trang bản đồ: chi tiết, điểm đánh giá và khung giờ hôm nay */
export async function loadMapCourt(
  slug: string,
): Promise<{ ok: true; data: MapCourtDetail } | { ok: false; message: string }> {
  const parsed = z.string().min(1).max(200).safeParse(slug);
  if (!parsed.success) return { ok: false, message: "Sân không hợp lệ." };
  try {
    const detail = await getPublicCourt(parsed.data);
    if (!detail) return { ok: false, message: "Không tìm thấy sân." };
    const [ratings, today] = await Promise.all([
      ratingApi.list(detail.id, 1).catch(() => null),
      courtBookingApi.availability(detail.id, todayVietnam()).catch(() => null),
    ]);
    return {
      ok: true,
      data: {
        detail,
        rating: {
          average: ratings?.summary.average ?? null,
          total: ratings?.summary.total ?? 0,
        },
        today,
      },
    };
  } catch (error) {
    if (error instanceof BackendError) return { ok: false, message: error.message };
    return { ok: false, message: "Không tải được thông tin sân." };
  }
}

export type RouteResult = {
  distance: number | null;
  duration: number | null;
  /** [lng, lat] */
  coordinates: [number, number][];
  steps: { instruction: string; name: string; distance: number }[];
};

const point = z.object({
  fromLat: z.number().min(-90).max(90),
  fromLng: z.number().min(-180).max(180),
  toLat: z.number().min(-90).max(90),
  toLng: z.number().min(-180).max(180),
});

/**
 * Dẫn đường qua backend (OpenRouteService, khoá nằm ở backend). `fallback: true` nghĩa là backend tắt hoặc hết lượt:
 * trình duyệt tự dùng OSRM công cộng như 365sport.
 */
export async function loadRoute(
  input: unknown,
): Promise<{ ok: true; data: RouteResult } | { ok: false; fallback: boolean; message: string }> {
  const body = point.safeParse(input);
  if (!body.success) return { ok: false, fallback: false, message: "Toạ độ không hợp lệ." };
  try {
    const data = await backendFetch<RouteResult>("/public/directions", { body: body.data });
    return { ok: true, data };
  } catch (error) {
    const message = error instanceof BackendError ? error.message : "Không tìm được đường đi.";
    return { ok: false, fallback: true, message };
  }
}
