import "server-only";
import { foldVietnamese } from "@/lib/vietnamese";

/**
 * Đơn vị hành chính Việt Nam hiện hành (sau sáp nhập 2025: Tỉnh/Thành phố → Phường/Xã, không còn cấp huyện) từ
 * API công khai https://provinces.open-api.vn/api/v2/. Gọi từ server (route `/api/admin/locations/*`), không gọi
 * thẳng từ trình duyệt; kết quả cache trong bộ nhớ 24 giờ vì dữ liệu hành chính ít đổi.
 */
const BASE = "https://provinces.open-api.vn/api/v2";
const TTL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;
/** Kết nối đầu tới API công khai đôi khi chậm hoặc lỗi thoáng qua: thử tối đa 2 lần */
const ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;

export type LocationOption = { code: number; name: string };

export class LocationsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LocationsError";
  }
}

type CacheEntry = { at: number; value: LocationOption[] };
const cache = new Map<string, CacheEntry>();
/** Yêu cầu đang chạy: nhiều người mở cùng lúc chỉ gọi API một lần */
const inflight = new Map<string, Promise<LocationOption[]>>();

/** Bỏ tiền tố loại đơn vị ("Thành phố", "Tỉnh", "Phường", "Xã", "Đặc khu") để sắp theo tên riêng */
const sortKey = (name: string) =>
  foldVietnamese(name).replace(/^(thanh pho|tinh|phuong|xa|dac khu|thi tran)\s+/, "");

function sortByName(items: LocationOption[]): LocationOption[] {
  return [...items].sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), "vi"));
}

async function load(key: string, path: string): Promise<LocationOption[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const pending = inflight.get(key);
  if (pending) return pending;

  const request = (async () => {
    let response: Response | null = null;
    let failure = "Không kết nối được dịch vụ địa chỉ. Vui lòng thử lại sau.";
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        response = await fetch(`${BASE}${path}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { Accept: "application/json" },
        });
        // 4xx là lỗi yêu cầu, thử lại cũng vậy; chỉ thử lại khi API lỗi phía họ (5xx)
        if (response.status < 500) break;
        failure = "Dịch vụ địa chỉ đang gặp lỗi. Vui lòng thử lại sau.";
      } catch {
        failure = "Không kết nối được dịch vụ địa chỉ. Vui lòng thử lại sau.";
      }
      response = null;
      if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
    if (!response) throw new LocationsError(failure);
    if (!response.ok)
      throw new LocationsError("Dịch vụ địa chỉ đang gặp lỗi. Vui lòng thử lại sau.");
    const data: unknown = await response.json().catch(() => null);
    if (!Array.isArray(data)) throw new LocationsError("Dịch vụ địa chỉ trả dữ liệu không đúng.");
    const value = sortByName(
      data.flatMap((item: unknown) => {
        const row = item as { code?: unknown; name?: unknown };
        return typeof row.code === "number" && typeof row.name === "string"
          ? [{ code: row.code, name: row.name }]
          : [];
      }),
    );
    cache.set(key, { at: Date.now(), value });
    return value;
  })().finally(() => inflight.delete(key));

  inflight.set(key, request);
  return request;
}

/** Danh sách Tỉnh/Thành phố hiện hành (34 đơn vị), sắp theo tên */
export const listProvinces = () => load("p", "/p/");

/** Danh sách Phường/Xã/Đặc khu của một Tỉnh/Thành phố, sắp theo tên */
export const listWards = (provinceCode: number) =>
  load(`w:${provinceCode}`, `/w/?province=${provinceCode}`);
