/**
 * Bản đồ (Leaflet). Lớp nền tạm dùng Esri World Street Map, không cần API key.
 * - Không dùng tile.openstreetmap.org: một số mạng tại Việt Nam chặn domain này (lỗi chứng chỉ).
 * - CARTO basemaps hiện đòi API key khi gọi từ trình duyệt.
 *
 * TRƯỚC KHI LÊN PRODUCTION: tile miễn phí của Esri có điều kiện cho mục đích thương mại
 * (https://www.esri.com/en-us/legal/terms/full-master-agreement). Chọn nhà cung cấp có giấy phép phù hợp
 * (vd Mapbox, Google Maps, Goong) và đổi URL + ghi nguồn tại đây.
 */
export const MAP_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

export const MAP_ATTRIBUTION = "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap";

/** Khung nhìn khi không có chỗ ở nào để đặt nhãn: toàn Việt Nam. */
export const MAP_DEFAULT_VIEW = { center: [16.0, 106.5] as [number, number], zoom: 5 };
