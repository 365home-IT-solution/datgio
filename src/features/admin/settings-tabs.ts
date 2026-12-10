/** Các tab của trang Cài đặt, theo module. `key` khớp `tab` của từng nhóm cấu hình ở `backend/src/integrations/integration-fields.ts` */
export const SETTINGS_TABS = [
  {
    key: "brand",
    label: "Thương hiệu",
    description: "Tên, logo, favicon, màu chủ đạo và trạng thái hoạt động của website.",
  },
  {
    key: "seo",
    label: "SEO",
    description: "Thẻ meta mặc định, Open Graph và Twitter Card cho trang chưa có SEO riêng.",
  },
  {
    key: "tracking",
    label: "Mã theo dõi",
    description: "Google Analytics, Tag Manager, xác minh Google và mã nhúng tuỳ chỉnh.",
  },
  {
    key: "payment",
    label: "Thanh toán",
    description:
      "Kênh thanh toán chung của nền tảng. Tài khoản ngân hàng nhận tiền từng cơ sở nhập ở mục Tài khoản ngân hàng.",
  },
  {
    key: "loyalty",
    label: "Giảm giá khách quen",
    description:
      "Tự động giảm giá cho khách đặt sân lại theo số đơn đã thanh toán. Mặc định tắt; đối tác có thể ghi đè.",
  },
  {
    key: "zalo",
    label: "Zalo",
    description:
      "Kết nối Zalo OA và các mẫu tin ZNS: mã OTP, đặt sân thành công, nhắc lịch, huỷ đặt sân.",
  },
  {
    key: "notify",
    label: "Thông báo",
    description: "Các kênh gửi thông báo cho khách và nhân viên: đẩy app, email, Telegram.",
  },
  {
    key: "map",
    label: "Bản đồ",
    description: "Nền bản đồ và dẫn đường tới sân.",
  },
  {
    key: "auth",
    label: "Đăng nhập",
    description: "Đăng nhập bằng Google và hiển thị nút đăng nhập trên website.",
  },
] as const;

export type SettingsTabKey = (typeof SETTINGS_TABS)[number]["key"];
