/** Thông báo hàng loạt của admin (`backend/src/broadcasts`) */
export const BROADCAST_STATUS = {
  scheduled: "Chờ gửi",
  sent: "Đã gửi",
  cancelled: "Đã huỷ",
} as const;

export type BroadcastStatus = keyof typeof BROADCAST_STATUS;

export type Broadcast = {
  id: number;
  title: string;
  body: string;
  audience: "all" | "phones";
  phones: string[];
  scheduledAt: string | null;
  sentAt: string | null;
  status: BroadcastStatus;
  sentCount: number;
  /** Số điện thoại không thuộc khách nào đang hoạt động */
  missingCount: number;
  createdAt: string;
};

export type BroadcastPage = { items: Broadcast[]; total: number; page: number; limit: number };

export type BroadcastInput = {
  title: string;
  body: string;
  audience: "all" | "phones";
  phones: string[] | null;
  /** ISO có múi giờ; bỏ trống = gửi ngay */
  scheduledAt: string | null;
};
