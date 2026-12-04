import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { SkillAssessForm } from "@/features/player-skill/components/skill-assess-form";
import { loadSkills } from "@/features/player-skill/load";

export const metadata: Metadata = { title: "Đánh giá khách" };

export default async function NewPlayerSkillPage() {
  const { levels, sports } = await loadSkills((api, token) => api.adminList(token, { page: 1 }));
  return (
    <>
      <AdminPageHeader
        title="Đánh giá khách"
        description="Chọn khách, môn và trình độ. Trình độ lưu ở đây là đã xác nhận, khách không tự đổi được."
      />
      <SkillAssessForm skill={null} levels={levels} sports={sports} />
    </>
  );
}
