/** Kiểu dữ liệu đội nhóm (API `teams` và `admin/teams` của backend) */

export type TeamMyStatus =
  "leader" | "approved" | "pending" | "invited" | "rejected" | "declined" | null;

export type TeamSummary = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  status: "active" | "disbanded";
  leaderName: string;
  memberCount: number;
  isLeader: boolean;
  myStatus: TeamMyStatus;
  pendingCount: number | null;
  createdAt: string;
};

export type TeamMemberItem = {
  memberId: number | null;
  customerId: string;
  name: string;
  phone: string | null;
  isLeader: boolean;
  joinedAt: string | null;
};

export type TeamWaitingItem = {
  memberId: number;
  customerId: string;
  name: string;
  phone: string | null;
  requestedAt: string | null;
};

/** Chi tiết nhóm: người ngoài chỉ có phần tóm tắt, thành viên thêm `members`, trưởng nhóm thêm hai danh sách chờ */
export type TeamDetail = TeamSummary & {
  members?: TeamMemberItem[];
  pendingRequests?: TeamWaitingItem[];
  invited?: TeamWaitingItem[];
};

export type TeamPendingItem = {
  memberId: number;
  status: "pending" | "invited";
  requestedAt: string | null;
  invitedBy: string | null;
  team: TeamSummary;
};

export type TeamMessage = {
  id: number;
  customerId: string;
  name: string;
  body: string;
  isMine: boolean;
  createdAt: string;
};

export type TeamPreview = {
  code: string;
  name: string;
  description: string | null;
  leaderName: string;
  memberCount: number;
};

export type TeamShare = { code: string; name: string; shareText: string };

export type AdminTeam = TeamSummary & { leaderPhone: string | null };

export type AdminTeamPage = { items: AdminTeam[]; total: number; page: number; limit: number };

export type AdminTeamDetail = AdminTeam & {
  leaderId: string;
  disbandedAt: string | null;
  members: {
    memberId: number;
    customerId: string;
    name: string;
    phone: string | null;
    status: "pending" | "invited" | "approved" | "rejected" | "declined";
    requestedAt: string | null;
    decidedAt: string | null;
  }[];
};

export const TEAM_MEMBER_STATUS: Record<AdminTeamDetail["members"][number]["status"], string> = {
  pending: "Xin vào nhóm",
  invited: "Đã mời",
  approved: "Thành viên",
  rejected: "Bị từ chối",
  declined: "Từ chối lời mời",
};
