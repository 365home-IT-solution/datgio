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
export type SettingsTab =
  "brand" | "seo" | "tracking" | "payment" | "loyalty" | "zalo" | "notify" | "map" | "auth";

export type IntegrationGroup = {
  key: string;
  tab: SettingsTab;
  title: string;
  description: string;
  fields: IntegrationField[];
};

export const INTEGRATION_GROUPS: IntegrationGroup[] = [
  {
    key: "brand",
    tab: "brand",
    title: "Thương hiệu",
    description: "Tên, logo và biểu tượng hiển thị trên website và app.",
    fields: [
      { key: "BRAND_NAME", label: "Tên thương hiệu", kind: "text" },
      {
        key: "CONTACT_FORM_ID",
        label: "Biểu mẫu liên hệ (mã biểu mẫu)",
        kind: "text",
        hint: "Mã biểu mẫu tạo ở mục Biểu mẫu; hiện dưới các kênh liên hệ ở trang Liên hệ. Biểu mẫu có thể có trường tệp đính kèm (PDF, ảnh, Excel, Word, tối đa 10 MB). Để trống là không hiện biểu mẫu.",
      },
      {
        key: "BRAND_LOGO",
        label: "Logo (đường dẫn ảnh)",
        kind: "text",
        hint: "Chọn ảnh ở Thư viện media rồi dán đường dẫn vào đây.",
      },
      { key: "BRAND_LOGO_LIGHT", label: "Logo bản sáng", kind: "text", hint: "Dùng trên nền tối." },
      {
        key: "BRAND_LOGO_HEIGHT",
        label: "Chiều cao logo (px)",
        kind: "text",
        hint: "Số từ 16 đến 120.",
      },
      { key: "SITE_FAVICON", label: "Favicon (đường dẫn ảnh)", kind: "text" },
      {
        key: "SITE_PRIMARY_COLOR",
        label: "Màu chủ đạo",
        kind: "text",
        hint: "Mã màu, vd #0f766e.",
      },
      {
        key: "SITE_ACTIVE",
        label: "Trạng thái website",
        kind: "select",
        hint: "Tắt để báo website đang bảo trì.",
        options: [
          { value: "on", label: "Đang hoạt động" },
          { value: "off", label: "Bảo trì" },
        ],
      },
    ],
  },
  {
    key: "popup",
    tab: "brand",
    title: "Popup trang chủ",
    description:
      "Ảnh popup chọn ở mục Popup. Ở đây đặt tiêu đề, nút, lúc hiện và tần suất hiện lại (như popup của 365sport).",
    fields: [
      {
        key: "POPUP_ENABLED",
        label: "Bật popup",
        kind: "select",
        hint: "Mặc định bật khi đã có ảnh popup.",
        options: [
          { value: "on", label: "Bật" },
          { value: "off", label: "Tắt" },
        ],
      },
      {
        key: "POPUP_TITLE",
        label: "Tiêu đề",
        kind: "text",
        hint: "Hiện phía trên ảnh; để trống là không hiện.",
      },
      {
        key: "POPUP_BUTTON_TEXT",
        label: "Chữ trên nút",
        kind: "text",
        hint: "Để trống là không hiện nút.",
      },
      {
        key: "POPUP_BUTTON_URL",
        label: "Đường dẫn của nút",
        kind: "text",
        hint: "Đường dẫn nội bộ (/khuyen-mai/) hoặc https://...",
      },
      {
        key: "POPUP_BUTTON_TARGET",
        label: "Mở đường dẫn của nút",
        kind: "select",
        options: [
          { value: "_self", label: "Cùng tab" },
          { value: "_blank", label: "Tab mới" },
        ],
      },
      {
        key: "POPUP_DISPLAY_MODE",
        label: "Chế độ hiển thị",
        kind: "select",
        hint: "Rời trang chỉ có trên máy tính; điện thoại sẽ hiện sau 20 giây.",
        options: [
          { value: "auto", label: "Ngay khi vào trang" },
          { value: "delay", label: "Sau một khoảng thời gian" },
          { value: "scroll", label: "Khi cuộn trang" },
          { value: "exit", label: "Khi sắp rời trang" },
        ],
      },
      {
        key: "POPUP_DELAY_SECONDS",
        label: "Thời gian trễ (giây)",
        kind: "text",
        hint: "Dùng cho chế độ 'Sau một khoảng thời gian'; 1 đến 300.",
      },
      {
        key: "POPUP_SCROLL_PERCENT",
        label: "Phần trăm cuộn",
        kind: "text",
        hint: "Dùng cho chế độ 'Khi cuộn trang'; 1 đến 100.",
      },
      {
        key: "POPUP_FREQUENCY",
        label: "Tần suất hiện lại",
        kind: "select",
        hint: "Mặc định: mỗi phiên trình duyệt một lần.",
        options: [
          { value: "session", label: "Mỗi phiên trình duyệt một lần" },
          { value: "day", label: "Mỗi ngày một lần" },
          { value: "always", label: "Mỗi lần mở trang" },
          { value: "once", label: "Chỉ một lần duy nhất" },
        ],
      },
    ],
  },
  {
    key: "seo",
    tab: "seo",
    title: "SEO mặc định",
    description:
      "Giá trị dùng cho mọi trang chưa có SEO riêng: thẻ meta, Open Graph và Twitter Card.",
    fields: [
      { key: "SEO_TITLE", label: "Tiêu đề", kind: "text" },
      { key: "SEO_DESCRIPTION", label: "Mô tả", kind: "textarea", hint: "Nên dưới 160 ký tự." },
      { key: "SEO_KEYWORDS", label: "Từ khoá", kind: "text", hint: "Ngăn cách bằng dấu phẩy." },
      {
        key: "SEO_CANONICAL",
        label: "Canonical",
        kind: "text",
        hint: "Địa chỉ gốc của website, vd https://datgio.vn",
      },
      {
        key: "SEO_ROBOTS",
        label: "Robots",
        kind: "select",
        options: [
          { value: "index,follow", label: "index, follow" },
          { value: "noindex,follow", label: "noindex, follow" },
          { value: "index,nofollow", label: "index, nofollow" },
          { value: "noindex,nofollow", label: "noindex, nofollow" },
        ],
      },
      { key: "SEO_AUTHOR", label: "Tác giả", kind: "text" },
      { key: "OG_TYPE", label: "Open Graph: loại", kind: "text", hint: "vd website" },
      { key: "OG_TITLE", label: "Open Graph: tiêu đề", kind: "text" },
      { key: "OG_DESCRIPTION", label: "Open Graph: mô tả", kind: "textarea" },
      { key: "OG_IMAGE", label: "Open Graph: ảnh (đường dẫn)", kind: "text" },
      { key: "OG_LOCALE", label: "Open Graph: ngôn ngữ", kind: "text", hint: "vd vi_VN" },
      {
        key: "TWITTER_CARD",
        label: "Twitter Card",
        kind: "select",
        options: [
          { value: "summary", label: "summary" },
          { value: "summary_large_image", label: "summary_large_image" },
        ],
      },
      { key: "TWITTER_TITLE", label: "Twitter: tiêu đề", kind: "text" },
      { key: "TWITTER_DESCRIPTION", label: "Twitter: mô tả", kind: "textarea" },
      { key: "TWITTER_IMAGE", label: "Twitter: ảnh (đường dẫn)", kind: "text" },
      { key: "TWITTER_SITE", label: "Twitter: tài khoản site", kind: "text", hint: "vd @datgio" },
      { key: "TWITTER_CREATOR", label: "Twitter: tài khoản tác giả", kind: "text" },
    ],
  },
  {
    key: "analytics",
    tab: "tracking",
    title: "Google Analytics và Tag Manager",
    description: "Đo lượng truy cập và xác minh quyền sở hữu website với Google.",
    fields: [
      {
        key: "GA_ENABLED",
        label: "Google Analytics",
        kind: "select",
        options: [
          { value: "on", label: "Bật" },
          { value: "off", label: "Tắt" },
        ],
      },
      {
        key: "GA_ID",
        label: "Mã đo lường (Measurement ID)",
        kind: "text",
        hint: "vd G-XXXXXXXXXX",
      },
      {
        key: "GTM_ENABLED",
        label: "Google Tag Manager",
        kind: "select",
        options: [
          { value: "on", label: "Bật" },
          { value: "off", label: "Tắt" },
        ],
      },
      { key: "GTM_ID", label: "Mã container", kind: "text", hint: "vd GTM-XXXXXXX" },
      { key: "GOOGLE_SITE_VERIFICATION", label: "Mã xác minh Google Search Console", kind: "text" },
    ],
  },
  {
    key: "scripts",
    tab: "tracking",
    title: "Mã nhúng tuỳ chỉnh",
    description:
      "Đoạn mã chèn vào website (chat, pixel quảng cáo...). Chỉ dán mã từ nguồn tin cậy vì mã chạy trên mọi trang của khách.",
    fields: [
      { key: "SCRIPT_HEADER", label: "Trong thẻ head", kind: "textarea" },
      { key: "SCRIPT_BODY_TOP", label: "Đầu thẻ body", kind: "textarea" },
      { key: "SCRIPT_BODY_BOTTOM", label: "Cuối thẻ body", kind: "textarea" },
    ],
  },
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
    key: "loyalty",
    tab: "loyalty",
    title: "Giảm giá khách quen",
    description:
      "Tự động giảm giá cho khách đặt sân lại (tính theo số điện thoại đã có đơn thanh toán thành công trước đó). Đây là cài đặt mặc định; từng đối tác có thể ghi đè trong hồ sơ đối tác. Mặc định tắt.",
    fields: [
      {
        key: "LOYALTY_DISCOUNT_ENABLED",
        label: "Kích hoạt giảm giá khách quen",
        kind: "select",
        hint: "Tắt thì không đơn nào được giảm, dù khách đã đặt nhiều lần. Không áp dụng cho đơn đặt cả ngày.",
        options: [
          { value: "false", label: "Tắt" },
          { value: "true", label: "Bật" },
        ],
      },
      {
        key: "LOYALTY_DISCOUNT_RATE_2ND_ORDER",
        label: "% giảm cho đơn thanh toán thứ 2",
        kind: "text",
        hint: "Số từ 0 đến 100, vd 5.",
      },
      {
        key: "LOYALTY_DISCOUNT_RATE_3RD_PLUS",
        label: "% giảm cho đơn thanh toán thứ 3 trở đi",
        kind: "text",
        hint: "Số từ 0 đến 100, vd 10.",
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
