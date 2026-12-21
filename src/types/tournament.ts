/** Kiểu dữ liệu giải đấu (API `tournaments` và `admin/tournaments` của backend) */

export type TournamentStatus = "draft" | "open" | "ongoing" | "finished" | "cancelled";

export const TOURNAMENT_STATUS: Record<TournamentStatus, string> = {
  draft: "Nháp",
  open: "Đang mở đăng ký",
  ongoing: "Đang diễn ra",
  finished: "Đã kết thúc",
  cancelled: "Đã huỷ",
};

/** Nhãn trạng thái cho khách: giải đang mở nhưng quá hạn hoặc đủ đội thì không còn là "Đang mở đăng ký" */
export const tournamentStatusLabel = (item: { status: TournamentStatus; canRegister: boolean }) =>
  item.status === "open" && !item.canRegister ? "Đã đóng đăng ký" : TOURNAMENT_STATUS[item.status];

export type TournamentSummary = {
  id: number;
  partnerId: string | null;
  title: string;
  location: string | null;
  banner: string | null;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  maxTeams: number;
  approvedTeams: number;
  entryFee: number;
  prizeInfo: string | null;
  status: TournamentStatus;
  canRegister: boolean;
};

export type TournamentPage = {
  items: TournamentSummary[];
  total: number;
  page: number;
  limit: number;
};

export type TournamentMatch = {
  id: number;
  round: string | null;
  teamAId: number;
  teamA: string | null;
  teamBId: number;
  teamB: string | null;
  scheduledAt: string | null;
  venue: string | null;
  scoreA: number | null;
  scoreB: number | null;
  status: "scheduled" | "finished";
};

export type Standing = {
  teamId: number;
  teamName: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
};

export type TournamentDetail = TournamentSummary & {
  description: string | null;
  teams?: { teamId: number; name: string | null; code: string | null }[];
  matches?: TournamentMatch[];
  standings: Standing[];
};

export type MyTournament = {
  tournamentId: number;
  title: string;
  teamCode: string | null;
  teamName: string | null;
  status: "pending" | "approved" | "rejected";
  feePaid: boolean;
  entryFee: number;
  startDate: string;
};

export type TournamentRegistration = {
  id: number;
  teamId: number;
  teamName: string | null;
  teamCode: string | null;
  leaderName: string | null;
  leaderPhone: string | null;
  status: "pending" | "approved" | "rejected";
  feePaid: boolean;
  note: string | null;
  createdAt: string;
};

export type TournamentInput = {
  partnerId: string | null;
  title: string;
  description: string | null;
  location: string | null;
  banner: string | null;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  maxTeams: number;
  entryFee: number;
  prizeInfo: string | null;
  status: TournamentStatus;
};

export type MatchInput = {
  teamAId: number;
  teamBId: number;
  round: string | null;
  scheduledAt: string | null;
  venue: string | null;
  scoreA: number | null;
  scoreB: number | null;
};
