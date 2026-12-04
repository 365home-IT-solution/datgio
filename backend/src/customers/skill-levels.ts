/** Thang trình độ người chơi dùng chung toàn hệ thống (như `SkillLevels` của 365sport), thứ tự từ thấp đến cao */
export const SKILL_LEVELS = ["beginner", "intermediate", "advanced", "pro"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

/** `sport_type` của trình độ chung (không theo môn nào) */
export const GENERAL_SPORT = "general";

export const SKILL_INFO: Record<SkillLevel, { label: string; rank: number; description: string }> =
  {
    beginner: {
      label: "Mới chơi",
      rank: 1,
      description: "Mới làm quen, chơi để giải trí, chưa nắm vững luật và kỹ thuật cơ bản.",
    },
    intermediate: {
      label: "Trung bình",
      rank: 2,
      description: "Nắm luật và kỹ thuật cơ bản, chơi đều tay, đã tham gia các buổi giao lưu.",
    },
    advanced: {
      label: "Khá",
      rank: 3,
      description:
        "Kỹ thuật tốt, chiến thuật rõ ràng, thường xuyên thi đấu giao hữu hoặc phong trào.",
    },
    pro: {
      label: "Chuyên nghiệp",
      rank: 4,
      description: "Thi đấu giải, có huấn luyện bài bản hoặc đã từng thi đấu chuyên nghiệp.",
    },
  };

export const skillOptions = () => SKILL_LEVELS.map((value) => ({ value, ...SKILL_INFO[value] }));

export const skillLabel = (level: string | null) =>
  level ? (SKILL_INFO[level as SkillLevel]?.label ?? level) : null;
