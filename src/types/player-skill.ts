/** Kiểu dữ liệu trình độ người chơi (API `player-skills` và `admin/player-skills` của backend) */

export type SkillLevelOption = {
  value: string;
  label: string;
  rank: number;
  description: string;
};

export type SportOption = { sportType: string; name: string };

export type PlayerSkill = {
  id: number;
  sportType: string;
  level: string;
  levelLabel: string | null;
  source: "self" | "staff";
  /** Đã được nhân viên sân xác nhận: khách không tự đổi hoặc xoá được */
  verified: boolean;
  note: string | null;
  assessedAt: string | null;
  assessmentRequestedAt: string | null;
  updatedAt: string;
};

export type MySkills = {
  skills: PlayerSkill[];
  levels: SkillLevelOption[];
  sports: SportOption[];
};

export type SkillHistoryItem = {
  sportType?: string;
  fromLevel: string | null;
  toLevel: string | null;
  toLevelLabel: string | null;
  source: "self" | "staff";
  changedBy?: string | null;
  note: string | null;
  createdAt: string;
};

export type AdminSkill = PlayerSkill & {
  assessedBy: string | null;
  customer: { id: string; fullName: string | null; phone: string } | null;
};

export type AdminSkillPage = {
  items: AdminSkill[];
  total: number;
  page: number;
  limit: number;
  requestedCount: number;
  levels: SkillLevelOption[];
  sports: SportOption[];
};

export const GENERAL_SPORT = "general";
