/**
 * Danh sách cấu hình dịch vụ ngoài admin nhập được. `key` trùng tên biến môi trường tương ứng: admin chưa nhập thì dùng
 * biến môi trường. Khoá bí mật (`secret`) được mã hoá khi lưu và không bao giờ trả ra API.
 */
export type FieldKind = "text" | "secret" | "select" | "textarea";

export type IntegrationField = {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  options?: { value: string; label: string }[];
};

/** Tab của trang Cài đặt: các tab khai báo ở `src/features/admin/settings-tabs.ts` phải khớp các khoá này */
export type SettingsTab = "payment" | "zalo" | "notify" | "map" | "auth";

export type IntegrationGroup = {
  key: string;
  tab: SettingsTab;
  title: string;
  description: string;
  fields: IntegrationField[];
};

export const INTEGRATION_GROUPS: IntegrationGroup[] = [
  {
    key: "payos",
    tab: "payment",
    title: "PayOS",
    description:
      "Kênh thanh toán chung của nền tảng (my.payos.vn > Kênh thanh toán). Đối tác có thể nhập khoá riêng; đối tác chưa có thì dùng cặp khoá này.",
    fields: [
      { key: "PAYOS_CLIENT_ID", label: "Client ID", kind: "text" },
      { key: "PAYOS_API_KEY", label: "API Key", kind: "secret" },
      {
        key: "PAYOS_CHECKSUM_KEY",
        label: "Checksum Key",
        kind: "secret",
        hint: "Dùng ký và kiểm tra webhook /webhooks/payos.",
      },
      {
        key: "PAYOS_RETURN_URL",
        label: "Trang khách quay về",
        kind: "text",
        hint: "Sau khi thanh toán hoặc huỷ ở PayOS, vd https://datgio.vn/account/",
      },
    ],
  },
  {
    key: "zalo",
    tab: "zalo",
    title: "Zalo OA và ZNS",
    description: "Gửi mã OTP và thông báo qua Zalo ZNS (business.zalo.me).",
    fields: [
      {
        key: "OTP_MODE",
        label: "Chế độ gửi OTP",
        kind: "select",
        hint: "Chế độ thử không gửi tin, chấp nhận mã 6 số bất kỳ; không dùng ở production.",
        options: [
          { value: "zns", label: "Gửi qua Zalo ZNS" },
          { value: "dev", label: "Thử nghiệm (không gửi tin)" },
        ],
      },
      { key: "ZALO_APP_ID", label: "App ID", kind: "text" },
      { key: "ZALO_APP_SECRET", label: "App Secret", kind: "secret" },
      { key: "ZALO_ACCESS_TOKEN", label: "Access Token của OA", kind: "secret" },
      { key: "ZALO_REFRESH_TOKEN", label: "Refresh Token của OA", kind: "secret" },
      { key: "ZALO_OTP_TEMPLATE_ID", label: "Mã mẫu ZNS gửi OTP", kind: "text" },
      {
        key: "ZALO_TEMPLATE_BOOKING_SUCCESS",
        label: "Mã mẫu đặt sân thành công",
        kind: "text",
      },
      {
        key: "ZALO_TEMPLATE_BOOKING_REMINDER",
        label: "Mã mẫu nhắc lịch đặt sân",
        kind: "text",
      },
      {
        key: "ZALO_TEMPLATE_BOOKING_CANCELLED",
        label: "Mã mẫu huỷ đặt sân",
        kind: "text",
      },
    ],
  },
  {
    key: "fcm",
    tab: "notify",
    title: "Firebase (thông báo đẩy)",
    description: "Gửi thông báo đẩy tới app qua Firebase Cloud Messaging.",
    fields: [
      {
        key: "FCM_SERVICE_ACCOUNT",
        label: "Service account (JSON)",
        kind: "textarea",
        hint: "Dán nguyên nội dung tệp JSON tải từ Firebase Console > Project settings > Service accounts.",
      },
    ],
  },
  {
    key: "email",
    tab: "notify",
    title: "Email (SMTP)",
    description: "Gửi email thông báo và tài khoản cho khách và đối tác.",
    fields: [
      { key: "SMTP_HOST", label: "Máy chủ SMTP", kind: "text" },
      { key: "SMTP_PORT", label: "Cổng", kind: "text", hint: "Thường là 587 hoặc 465." },
      {
        key: "SMTP_ENCRYPTION",
        label: "Mã hoá kết nối",
        kind: "select",
        options: [
          { value: "tls", label: "TLS (STARTTLS, cổng 587)" },
          { value: "ssl", label: "SSL (cổng 465)" },
          { value: "none", label: "Không mã hoá" },
        ],
      },
      {
        key: "SMTP_TIMEOUT",
        label: "Thời gian chờ (giây)",
        kind: "text",
        hint: "Để trống dùng 30 giây.",
      },
      { key: "SMTP_USER", label: "Tài khoản", kind: "text" },
      { key: "SMTP_PASSWORD", label: "Mật khẩu", kind: "secret" },
      {
        key: "SMTP_FROM",
        label: "Địa chỉ gửi đi",
        kind: "text",
        hint: "vd Đặt sân <no-reply@datgio.vn>",
      },
      {
        key: "MAIL_TO",
        label: "Email nhận thông báo nội bộ",
        kind: "text",
        hint: "Nhiều địa chỉ ngăn cách bằng dấu phẩy. Dùng cho thông báo đơn mới, yêu cầu của khách.",
      },
    ],
  },
  {
    key: "directions",
    tab: "map",
    title: "Dẫn đường bản đồ (OpenRouteService)",
    description:
      "Chỉ đường trên bản đồ, tránh định tuyến qua Lào và Campuchia. Lấy API key miễn phí tại openrouteservice.org > Dashboard > Request a token (gói Free 2.000 lượt mỗi ngày). Tắt hoặc hết lượt thì bản đồ tự dùng OSRM công cộng.",
    fields: [
      {
        key: "ORS_ENABLED",
        label: "Dẫn đường qua OpenRouteService",
        kind: "select",
        options: [
          { value: "on", label: "Bật" },
          { value: "off", label: "Tắt (dùng OSRM công cộng)" },
        ],
      },
      { key: "ORS_API_KEY", label: "API key", kind: "secret" },
    ],
  },
  {
    key: "google",
    tab: "auth",
    title: "Đăng nhập bằng Google",
    description:
      "Lấy Client ID và Secret tại Google Cloud Console > APIs & Services > Credentials > OAuth 2.0 Client IDs. Địa chỉ chuyển hướng cần khai báo: <địa chỉ website>/api/auth/callback/google.",
    fields: [
      {
        key: "GOOGLE_LOGIN_ENABLED",
        label: "Cho phép đăng nhập bằng Google",
        kind: "select",
        options: [
          { value: "on", label: "Bật" },
          { value: "off", label: "Tắt" },
        ],
      },
      { key: "GOOGLE_CLIENT_ID", label: "Client ID", kind: "text" },
      { key: "GOOGLE_CLIENT_SECRET", label: "Client Secret", kind: "secret" },
    ],
  },
  {
    key: "telegram",
    tab: "notify",
    title: "Telegram",
    description: "Báo tin cho nhân viên qua bot Telegram.",
    fields: [
      { key: "TELEGRAM_BOT_TOKEN", label: "Bot token", kind: "secret" },
      { key: "TELEGRAM_CHAT_ID", label: "Chat ID nhận tin", kind: "text" },
    ],
  },
  {
    key: "carto",
    tab: "map",
    title: "Nền bản đồ (CARTO)",
    description:
      "Khoá CARTO Basemaps cho bản đồ trên website và app. Khoá phải đăng ký đúng tên miền đang chạy website, nếu không CARTO từ chối tải nền bản đồ.",
    fields: [{ key: "CARTO_BASEMAPS_KEY", label: "CARTO Basemaps API key", kind: "text" }],
  },
  {
    key: "auth-header",
    tab: "auth",
    title: "Nút đăng nhập trên website",
    description: "Bật để hiện nút Đăng nhập / Đăng ký ở thanh đầu trang của website và app.",
    fields: [
      {
        key: "AUTH_HEADER_ENABLED",
        label: "Hiện nút Đăng nhập / Đăng ký",
        kind: "select",
        options: [
          { value: "on", label: "Hiện" },
          { value: "off", label: "Ẩn" },
        ],
      },
    ],
  },
];

export const FIELD_BY_KEY = new Map(
  INTEGRATION_GROUPS.flatMap((group) => group.fields).map((field) => [field.key, field]),
);
