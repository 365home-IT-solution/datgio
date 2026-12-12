"use client";

import { useEffect, useState } from "react";
import { SearchSelect, type SearchOption } from "./search-select";

type Selection = { province: SearchOption | null; ward: SearchOption | null };

/** Danh sách đã tải, dùng lại giữa các lần mở form (dữ liệu hành chính ít đổi; server cũng cache 24 giờ) */
let provincesCache: SearchOption[] | null = null;
const wardsCache = new Map<number, SearchOption[]>();

async function fetchOptions(url: string): Promise<SearchOption[]> {
  const response = await fetch(url, { cache: "no-store" }).catch(() => null);
  const data: unknown = await response?.json().catch(() => null);
  if (!response?.ok || !Array.isArray(data)) {
    const message = (data as { message?: unknown } | null)?.message;
    throw new Error(typeof message === "string" ? message : "Không tải được danh sách địa chỉ.");
  }
  return data as SearchOption[];
}

/**
 * Hai ô chọn có tìm kiếm: Tỉnh/Thành phố rồi Phường/Xã, theo đơn vị hành chính hiện hành (sau sáp nhập 2025, không
 * còn cấp huyện). Dữ liệu từ API provinces.open-api.vn qua route nội bộ `/api/admin/locations/*`. Chọn tỉnh khác
 * thì phường cũ bị bỏ (phường thuộc tỉnh khác không còn đúng); chưa chọn tỉnh thì chưa chọn được phường.
 */
export function LocationFields({
  province,
  ward,
  onChange,
  apiBase = "/api/admin/locations",
}: Selection & {
  onChange: (next: Selection) => void;
  /** Đường dẫn gốc của route danh sách địa chỉ: mặc định cho admin, form công khai dùng `/api/locations` */
  apiBase?: string;
}) {
  const [provinces, setProvinces] = useState<SearchOption[]>(provincesCache ?? []);
  const [provincesError, setProvincesError] = useState("");
  const [wardsByProvince, setWardsByProvince] = useState<Record<number, SearchOption[]>>({});
  const [wardsError, setWardsError] = useState<Record<number, string>>({});
  // Tăng khi bấm "Thử lại" để chạy lại việc tải
  const [provincesAttempt, setProvincesAttempt] = useState(0);
  const [wardsAttempt, setWardsAttempt] = useState(0);

  useEffect(() => {
    if (provincesCache) return;
    let cancelled = false;
    fetchOptions(`${apiBase}/provinces/`)
      .then((data) => {
        provincesCache = data;
        if (!cancelled) setProvinces(data);
      })
      .catch((cause: Error) => !cancelled && setProvincesError(cause.message));
    return () => {
      cancelled = true;
    };
  }, [provincesAttempt, apiBase]);

  const provinceCode = province?.code;
  useEffect(() => {
    // Đã tải rồi thì dùng lại từ bộ nhớ (đọc ngay khi hiển thị, không cần đặt lại state)
    if (provinceCode === undefined || wardsCache.has(provinceCode)) return;
    let cancelled = false;
    fetchOptions(`${apiBase}/wards/?province=${provinceCode}`)
      .then((data) => {
        wardsCache.set(provinceCode, data);
        if (!cancelled) setWardsByProvince((current) => ({ ...current, [provinceCode]: data }));
      })
      .catch(
        (cause: Error) =>
          !cancelled && setWardsError((current) => ({ ...current, [provinceCode]: cause.message })),
      );
    return () => {
      cancelled = true;
    };
  }, [provinceCode, wardsAttempt, apiBase]);

  const wards =
    provinceCode === undefined
      ? []
      : (wardsByProvince[provinceCode] ?? wardsCache.get(provinceCode) ?? []);
  const wardsLoading =
    provinceCode !== undefined &&
    !(provinceCode in wardsByProvince) &&
    !wardsCache.has(provinceCode) &&
    !wardsError[provinceCode];
  const provincesLoading = provinces.length === 0 && !provincesError;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <SearchSelect
        label="Tỉnh/Thành phố"
        value={province}
        options={provinces}
        loading={provincesLoading}
        error={provincesError}
        onRetry={() => {
          setProvincesError("");
          setProvincesAttempt((current) => current + 1);
        }}
        placeholder="Chọn Tỉnh/Thành phố"
        searchPlaceholder="Tìm tỉnh, thành phố…"
        onChange={(next) => onChange({ province: next, ward: null })}
      />
      <SearchSelect
        label="Phường/Xã"
        value={ward}
        options={wards}
        disabled={!province}
        loading={wardsLoading}
        error={provinceCode === undefined ? "" : (wardsError[provinceCode] ?? "")}
        onRetry={() => {
          if (provinceCode === undefined) return;
          // Ghi chuỗi rỗng thay vì xoá khoá: rỗng nghĩa là không còn lỗi
          setWardsError((current) => ({ ...current, [provinceCode]: "" }));
          setWardsAttempt((current) => current + 1);
        }}
        placeholder={province ? "Chọn Phường/Xã" : "Chọn Tỉnh/Thành phố trước"}
        searchPlaceholder="Tìm phường, xã…"
        onChange={(next) => onChange({ province, ward: next })}
      />
    </div>
  );
}
