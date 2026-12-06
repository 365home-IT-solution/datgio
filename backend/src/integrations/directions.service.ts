import { Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { IntegrationSettingsService } from "./integration-settings.service.js";

const QUOTA_KEY = "ORS_QUOTA";
const ORS_URL = "https://api.openrouteservice.org/v2/directions/driving-car/geojson";

export const directionsBody = z.object({
  fromLat: z.number().min(-90).max(90),
  fromLng: z.number().min(-180).max(180),
  toLat: z.number().min(-90).max(90),
  toLng: z.number().min(-180).max(180),
});

type Quota = { limit: number; remaining: number; resetAt: string | null; checkedAt: string };

/**
 * Dẫn đường cho bản đồ (như DirectionsController của 365sport): API key OpenRouteService chỉ nằm ở backend. Tắt, hết lượt
 * hoặc lỗi kết nối thì trả `fallback: true` (422) để bản đồ chuyển sang OSRM công cộng.
 */
@Injectable()
export class DirectionsService {
  private readonly log = new Logger(DirectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: IntegrationSettingsService,
  ) {}

  private fallback(message: string) {
    return apiError(422, "directions_fallback", message, { fallback: true });
  }

  async quota(): Promise<Quota | null> {
    const row = await this.prisma.court_integration_settings.findUnique({
      where: { key: QUOTA_KEY },
    });
    if (!row) return null;
    try {
      return JSON.parse(row.value) as Quota;
    } catch {
      return null;
    }
  }

  /** Quota đọc từ header X-Ratelimit-* của lần gọi ORS gần nhất, ghi lại để hiện ở admin và để biết khi nào hết lượt */
  private async saveQuota(response: Response) {
    const limit = Number(response.headers.get("x-ratelimit-limit"));
    const remaining = Number(response.headers.get("x-ratelimit-remaining"));
    if (
      !Number.isFinite(limit) ||
      !Number.isFinite(remaining) ||
      response.headers.get("x-ratelimit-limit") === null
    ) {
      return;
    }
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    const quota: Quota = {
      limit,
      remaining,
      resetAt: Number.isFinite(reset) && reset > 0 ? new Date(reset * 1000).toISOString() : null,
      checkedAt: new Date().toISOString(),
    };
    const value = JSON.stringify(quota);
    await this.prisma.court_integration_settings.upsert({
      where: { key: QUOTA_KEY },
      create: { key: QUOTA_KEY, value, is_secret: false, updated_at: new Date() },
      update: { value, updated_at: new Date() },
    });
  }

  async route(input: z.infer<typeof directionsBody>) {
    const key = this.settings.get("ORS_API_KEY");
    if (this.settings.get("ORS_ENABLED") !== "on" || !key) {
      throw this.fallback("Dẫn đường qua OpenRouteService hiện đang tắt.");
    }
    // Biết từ lần gọi trước là đã hết lượt mà chưa tới giờ làm mới: không tốn thêm một lượt chắc chắn bị từ chối
    const quota = await this.quota();
    if (quota && quota.remaining <= 1 && quota.resetAt && new Date(quota.resetAt) > new Date()) {
      throw this.fallback("Đã hết lượt OpenRouteService hôm nay, tạm dùng OSRM.");
    }

    let response: Response;
    try {
      response = await fetch(ORS_URL, {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          coordinates: [
            [input.fromLng, input.fromLat],
            [input.toLng, input.toLat],
          ],
          options: { avoid_countries: ["LA", "KH"] },
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      this.log.warn(`Không gọi được OpenRouteService: ${(error as Error).message}`);
      throw this.fallback("Không kết nối được OpenRouteService, tạm dùng OSRM.");
    }
    await this.saveQuota(response).catch(() => undefined);
    if (response.status === 429) {
      throw this.fallback("Đã hết lượt OpenRouteService hôm nay, tạm dùng OSRM.");
    }
    if (!response.ok) {
      this.log.warn(`OpenRouteService trả ${response.status}`);
      throw apiError(422, "route_not_found", "Không tìm được tuyến đường phù hợp.");
    }
    const data = (await response.json().catch(() => null)) as {
      features?: {
        geometry?: { coordinates?: unknown };
        properties?: {
          segments?: {
            distance?: number;
            duration?: number;
            steps?: { type?: number; instruction?: string; name?: string; distance?: number }[];
          }[];
        };
      }[];
    } | null;
    const feature = data?.features?.[0];
    if (!feature) throw apiError(422, "route_not_found", "Không tìm được tuyến đường phù hợp.");
    const segment = feature.properties?.segments?.[0];
    return {
      distance: segment?.distance ?? null,
      duration: segment?.duration ?? null,
      // Thứ tự [lng, lat] như OSRM để bản đồ dùng chung một chỗ đổi sang [lat, lng]
      coordinates: feature.geometry?.coordinates ?? [],
      steps: (segment?.steps ?? []).map((step) => ({
        type: step.type ?? null,
        instruction: step.instruction ?? "",
        name: step.name ?? "",
        distance: step.distance ?? 0,
      })),
    };
  }
}
