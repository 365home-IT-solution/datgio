/** Kiểu dữ liệu quỹ nhóm góp tiền đặt sân (API `funds` và `admin/funds` của backend) */

export type FundStatus = "collecting" | "closed";

export const FUND_STATUS: Record<FundStatus, string> = {
  collecting: "Đang góp",
  closed: "Đã đóng",
};

export type FundSummary = {
  id: number;
  code: string;
  title: string;
  note: string | null;
  courtName: string | null;
  slotLabel: string | null;
  teamName: string | null;
  leaderName: string;
  targetAmount: number;
  collectedAmount: number;
  progressPercent: number;
  status: FundStatus;
  isLeader: boolean;
  createdAt: string;
  closedAt: string | null;
};

export type FundContribution = {
  id: number;
  customerId: string;
  name: string;
  amount: number;
  status: "pending" | "confirmed" | "rejected";
  createdAt: string;
};

export type FundMember = {
  id: number;
  customerId: string;
  name: string;
  phone: string | null;
  status: "pending" | "approved" | "rejected";
  requestedAt: string | null;
};

/** Trưởng nhóm và thành viên đã duyệt mới có phần tài khoản, QR, khoản góp */
export type FundDetail = FundSummary & {
  /** leader, pending, approved, rejected hoặc null (chưa xin vào) */
  membershipStatus: string | null;
  bankBin?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  qrUrl?: string | null;
  contributions?: FundContribution[];
  members?: FundMember[];
};

export type FundMessage = {
  id: number;
  customerId: string;
  name: string;
  body: string;
  isMine: boolean;
  createdAt: string;
};

export type FundInput = {
  title: string;
  note: string | null;
  targetAmount: number;
  bankBin: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  courtId: number | null;
  slotDate: string | null;
  slotStartMinute: number | null;
  slotEndMinute: number | null;
  teamCode: string | null;
};

export type AdminFundSummary = FundSummary & { leaderPhone: string | null };

export type AdminFundPage = {
  items: AdminFundSummary[];
  total: number;
  page: number;
  limit: number;
};

export type AdminFundDetail = AdminFundSummary & {
  bankBin: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  members: {
    id: number;
    name: string;
    phone: string | null;
    status: string;
    requestedAt: string | null;
  }[];
  contributions: {
    id: number;
    name: string;
    amount: number;
    status: "pending" | "confirmed" | "rejected";
    createdAt: string;
  }[];
};
