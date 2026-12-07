/**
 * Nhãn quần đảo Hoàng Sa, Trường Sa của Việt Nam vẽ đè lên bản đồ nền (các nền bản đồ miễn phí không ghi tên hai
 * quần đảo này hoặc ghi sai). Toạ độ [vĩ độ, kinh độ] là vị trí gần đúng, chỉ để đặt chữ.
 */
export const VN_ARCHIPELAGOS = [
  { name: "Quần đảo Hoàng Sa", position: [16.55, 111.9] as [number, number] },
  { name: "Quần đảo Trường Sa", position: [9.5, 113.7] as [number, number] },
];

/** Các đảo chính, hiện khi phóng to từ mức 7 */
export const VN_ISLANDS = [
  { name: "Đảo Phú Lâm", position: [16.83, 112.33] as [number, number] },
  { name: "Đảo Hoàng Sa", position: [16.53, 111.6] as [number, number] },
  { name: "Đảo Trị Tôn", position: [15.78, 111.2] as [number, number] },
  { name: "Đảo Song Tử Tây", position: [11.43, 114.33] as [number, number] },
  { name: "Đảo Nam Yết", position: [10.18, 114.37] as [number, number] },
  { name: "Đảo Sinh Tồn", position: [9.88, 114.33] as [number, number] },
  { name: "Đảo Trường Sa Lớn", position: [8.65, 111.92] as [number, number] },
  { name: "Đảo Thuyền Chài", position: [8.67, 111.67] as [number, number] },
];

/** Khung nhìn toàn Việt Nam gồm cả hai quần đảo: [[nam, tây], [bắc, đông]] */
export const VN_BOUNDS: [[number, number], [number, number]] = [
  [7.5, 102.5],
  [23.6, 116.5],
];
