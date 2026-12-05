-- Cấu hình các dịch vụ ngoài (PayOS, Zalo, Firebase, email, Telegram) do admin nhập trong trang Cài đặt tích hợp.
-- Khoá bí mật được mã hoá (AES-256-GCM, xem secret-box.ts) trước khi lưu; giá trị trống nghĩa là dùng biến môi trường.
CREATE TABLE IF NOT EXISTS "court_integration_settings" (
  "key"        varchar(100) PRIMARY KEY,
  "value"      text NOT NULL,
  "is_secret"  boolean NOT NULL DEFAULT false,
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
);
