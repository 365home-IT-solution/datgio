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

export type IntegrationGroup = {
  key: string;
  title: string;
  description: string;
  fields: IntegrationField[];
};

export const INTEGRATION_GROUPS: IntegrationGroup[] = [
  {
    key: "payos",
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
    ],
  },
  {
    key: "fcm",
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
    title: "Email (SMTP)",
    description: "Gửi email thông báo và tài khoản cho khách và đối tác.",
    fields: [
      { key: "SMTP_HOST", label: "Máy chủ SMTP", kind: "text" },
      { key: "SMTP_PORT", label: "Cổng", kind: "text", hint: "Thường là 587 hoặc 465." },
      { key: "SMTP_USER", label: "Tài khoản", kind: "text" },
      { key: "SMTP_PASSWORD", label: "Mật khẩu", kind: "secret" },
      {
        key: "SMTP_FROM",
        label: "Địa chỉ gửi đi",
        kind: "text",
        hint: "vd Đặt sân <no-reply@datgio.vn>",
      },
    ],
  },
  {
    key: "telegram",
    title: "Telegram",
    description: "Báo tin cho nhân viên qua bot Telegram.",
    fields: [
      { key: "TELEGRAM_BOT_TOKEN", label: "Bot token", kind: "secret" },
      { key: "TELEGRAM_CHAT_ID", label: "Chat ID nhận tin", kind: "text" },
    ],
  },
];

export const FIELD_BY_KEY = new Map(
  INTEGRATION_GROUPS.flatMap((group) => group.fields).map((field) => [field.key, field]),
);
