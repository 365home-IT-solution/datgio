/**
 * Gợi ý địa chỉ và tra toạ độ. Tạm dùng ArcGIS World Geocoding (Esri) vì gọi được từ trình duyệt mà
 * không cần API key; dữ liệu địa chỉ Việt Nam của Esri còn thiếu (nhiều số nhà không có).
 *
 * TRƯỚC KHI LÊN PRODUCTION: đổi sang Google Places (cần API key + bật billing) hoặc nhà cung cấp có
 * giấy phép lưu toạ độ. Chỉ cần sửa hai hàm trong file này; giao diện không phụ thuộc Esri.
 */

const BASE = "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer";

export type AddressSuggestion = { text: string; key: string };

export type GeocodedAddress = {
  street: string;
  ward: string;
  province: string;
  postalCode: string;
  /** [vĩ độ, kinh độ] */
  position: [number, number];
};

type EsriCandidate = {
  location: { x: number; y: number };
  attributes: Record<string, string | undefined>;
};

export async function suggestAddresses(
  text: string,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({
    text,
    countryCode: "VNM",
    maxSuggestions: "6",
    f: "json",
  });
  const response = await fetch(`${BASE}/suggest?${params}`, { signal });
  if (!response.ok) return [];
  const data = (await response.json()) as { suggestions?: { text: string; magicKey: string }[] };
  return (data.suggestions ?? []).map((item) => ({
    text: item.text.replace(/, VNM$/, ""),
    key: item.magicKey,
  }));
}

/** Tra địa chỉ chi tiết + toạ độ từ một gợi ý (`key`) hoặc một dòng địa chỉ tự nhập. */
export async function geocodeAddress(
  text: string,
  key?: string,
  signal?: AbortSignal,
): Promise<GeocodedAddress | null> {
  const params = new URLSearchParams({
    SingleLine: text,
    countryCode: "VNM",
    outFields: "StAddr,PlaceName,Nbrhd,District,City,Region,Postal",
    maxLocations: "1",
    f: "json",
  });
  if (key) params.set("magicKey", key);
  const response = await fetch(`${BASE}/findAddressCandidates?${params}`, { signal });
  if (!response.ok) return null;
  const data = (await response.json()) as { candidates?: EsriCandidate[] };
  const candidate = data.candidates?.[0];
  if (!candidate) return null;
  const a = candidate.attributes;
  const pick = (...values: (string | undefined)[]) => values.find((value) => value?.trim()) ?? "";
  return {
    street: pick(a.StAddr, a.PlaceName),
    ward: pick(a.Nbrhd, a.District, a.City),
    province: pick(a.Region, a.City),
    postalCode: pick(a.Postal),
    position: [candidate.location.y, candidate.location.x],
  };
}
