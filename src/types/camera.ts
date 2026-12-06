/** Camera an ninh của sân (`backend/src/cameras`) */
export type Camera = {
  id: number;
  courtId: number;
  courtName: string;
  name: string;
  streamKey: string;
  frigateCameraName: string | null;
  /** Địa chỉ RTSP không bao giờ trả về, chỉ cho biết đã khai báo hay chưa */
  hasRtsp: boolean;
  note: string | null;
  isActive: boolean;
  alertEnabled: boolean;
  alertStart: string | null;
  alertEnd: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
  /** Chỉ có sau khi lưu: không đăng ký được luồng với go2rtc (camera vẫn được lưu) */
  streamWarning?: string | null;
};

export type CameraInput = {
  courtId: number;
  name: string;
  streamKey: string;
  frigateCameraName: string | null;
  /** Bỏ qua = giữ nguyên, chuỗi rỗng = xoá */
  rtspUrl?: string;
  note: string | null;
  isActive: boolean;
  alertEnabled: boolean;
  alertStart: string | null;
  alertEnd: string | null;
};

export type CameraSettings = {
  baseUrl: string | null;
  username: string | null;
  hasPassword: boolean;
};

export type CameraSettingsInput = {
  baseUrl: string | null;
  username: string | null;
  /** Bỏ qua = giữ mật khẩu cũ, chuỗi rỗng = xoá */
  password?: string;
};

export type CameraAlert = {
  id: number;
  cameraId: number;
  cameraName: string;
  courtName: string;
  label: string;
  detectedAt: string;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  note: string | null;
};

export type CameraAlertPage = {
  items: CameraAlert[];
  total: number;
  page: number;
  limit: number;
  /** Số cảnh báo chưa xử lý (không phụ thuộc bộ lọc) */
  open: number;
};

export type CameraLive = { streamUrl: string; snapshotUrl: string; expiresInSeconds: number };
/** Giờ có ghi hình theo ngày (Frigate `recordings/summary`) */
export type CameraSummaryDay = {
  day: string;
  hours: { hour: string; events?: number; motion?: number; objects?: number; duration?: number }[];
};
export type CameraPlayback = { url: string; after: number; before: number };
