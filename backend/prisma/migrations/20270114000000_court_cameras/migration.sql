-- Camera an ninh của sân như Camera, CameraAlert, CameraSetting của 365sport.
-- Frigate/go2rtc là phần mềm NGOÀI do đối tác tự dựng: hệ thống chỉ lưu thông tin kết nối, quét sự kiện "người" ngoài giờ
-- mở cửa và ghi cảnh báo để nhân viên kiểm tra. Mật khẩu và RTSP được mã hoá trước khi lưu (xem camera-secret.ts).
CREATE TABLE IF NOT EXISTS "court_camera_settings" (
  "id"         smallint PRIMARY KEY DEFAULT 1,
  "base_url"   varchar(255),
  "username"   text,
  "password"   text,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_camera_settings_single_check" CHECK ("id" = 1)
);

CREATE TABLE IF NOT EXISTS "court_cameras" (
  "id"                    bigserial PRIMARY KEY,
  "court_id"              bigint NOT NULL,
  "name"                  varchar(255) NOT NULL,
  "stream_key"            varchar(255) NOT NULL,
  "frigate_camera_name"   varchar(255),
  "rtsp_url"              text,
  "note"                  varchar(500),
  "is_active"             boolean NOT NULL DEFAULT true,
  "alert_enabled"         boolean NOT NULL DEFAULT false,
  "alert_start_minute"    smallint,
  "alert_end_minute"      smallint,
  "alert_last_checked_at" timestamptz(6),
  "created_at"            timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at"            timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_cameras_court_foreign" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE,
  CONSTRAINT "court_cameras_stream_unique" UNIQUE ("court_id", "stream_key"),
  CONSTRAINT "court_cameras_alert_minutes_check" CHECK (
    ("alert_start_minute" IS NULL OR "alert_start_minute" BETWEEN 0 AND 1439)
    AND ("alert_end_minute" IS NULL OR "alert_end_minute" BETWEEN 0 AND 1439)
  )
);

CREATE TABLE IF NOT EXISTS "court_camera_alerts" (
  "id"               bigserial PRIMARY KEY,
  "camera_id"        bigint NOT NULL,
  "frigate_event_id" varchar(100) NOT NULL,
  "detected_at"      timestamptz(6) NOT NULL,
  "label"            varchar(50) NOT NULL DEFAULT 'person',
  "acknowledged_by"  varchar(36),
  "acknowledged_at"  timestamptz(6),
  "note"             varchar(500),
  "created_at"       timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "court_camera_alerts_camera_foreign" FOREIGN KEY ("camera_id") REFERENCES "court_cameras"("id") ON DELETE CASCADE,
  CONSTRAINT "court_camera_alerts_event_unique" UNIQUE ("camera_id", "frigate_event_id")
);
CREATE INDEX IF NOT EXISTS "court_camera_alerts_open_index" ON "court_camera_alerts" ("acknowledged_at", "detected_at" DESC);
