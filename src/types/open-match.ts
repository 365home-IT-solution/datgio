/** Kiểu dữ liệu "Tìm bạn chơi" (API `open-matches` và `admin/open-matches` của backend) */

export type OpenMatchStatus = "open" | "full" | "cancelled" | "expired";

export type OpenMatch = {
  id: number;
  hostName: string | null;
  hostPhone: string | null;
  courtId: number;
  courtName: string | null;
  courtSlug: string | null;
  unitId: number | null;
  unitName: string | null;
  playDate: string;
  startMinute: number;
  endMinute: number;
  playersNeeded: number;
  playersJoined: number;
  minSkillLevel: string | null;
  maxSkillLevel: string | null;
  pricePerPlayer: number | null;
  note: string | null;
  status: OpenMatchStatus;
  createdAt: string;
};

export type OpenMatchDetail = OpenMatch & {
  hostId: string;
  hostSkillLevel: string | null;
  participants: {
    customerId: string;
    fullName: string | null;
    skillLevel: string | null;
    joinedAt: string;
  }[];
};

export type OpenMatchPage = { items: OpenMatch[]; total: number; page: number; limit: number };

export type OpenMatchAdminPage = OpenMatchPage & {
  counts: Partial<Record<OpenMatchStatus, number>>;
};

export type OpenMatchInput = {
  bookingId: number;
  playersNeeded: number;
  minSkillLevel: string | null;
  maxSkillLevel: string | null;
  pricePerPlayer: number | null;
  note: string | null;
  bankBin: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
};

/** Trình độ từ thấp đến cao, nhãn như `SkillLevels` của 365sport */
export const SKILL_LABELS: Record<string, string> = {
  beginner: "Mới chơi",
  intermediate: "Trung bình",
  advanced: "Khá",
  pro: "Chuyên nghiệp",
};

export const OPEN_MATCH_STATUS: Record<
  OpenMatchStatus,
  { label: string; tone: "good" | "warn" | "neutral" | "bad" }
> = {
  open: { label: "Đang mở", tone: "good" },
  full: { label: "Đã đủ người", tone: "warn" },
  cancelled: { label: "Đã huỷ", tone: "bad" },
  expired: { label: "Hết hạn", tone: "neutral" },
};

/** "Khá trở lên", "Mới chơi đến Khá", "Mọi trình độ" */
export function skillRange(min: string | null, max: string | null): string {
  const low = min ? (SKILL_LABELS[min] ?? min) : null;
  const high = max ? (SKILL_LABELS[max] ?? max) : null;
  if (low && high) return low === high ? low : `${low} đến ${high}`;
  if (low) return `${low} trở lên`;
  if (high) return `Đến ${high}`;
  return "Mọi trình độ";
}
