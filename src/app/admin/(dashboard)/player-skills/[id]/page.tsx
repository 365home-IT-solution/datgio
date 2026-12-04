import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime } from "@/features/admin/format";
import { SkillAssessForm } from "@/features/player-skill/components/skill-assess-form";
import { loadSkills } from "@/features/player-skill/load";
import { idParam } from "@/features/warehouse/load";
import { GENERAL_SPORT } from "@/types/player-skill";

export const metadata: Metadata = { title: "Trình độ người chơi" };

export default async function PlayerSkillDetailPage({
  params,
}: PageProps<"/admin/player-skills/[id]">) {
  const id = idParam((await params).id);
  const [skill, history, list] = await loadSkills((api, token) =>
    Promise.all([api.adminGet(token, id), api.adminHistory(token, id), api.adminList(token, {})]),
  );
  const sport =
    skill.sportType === GENERAL_SPORT
      ? "Trình độ chung"
      : (list.sports.find((item) => item.sportType === skill.sportType)?.name ?? skill.sportType);
  const levelLabel = (value: string | null) =>
    value ? (list.levels.find((item) => item.value === value)?.label ?? value) : "Chưa có";

  return (
    <>
      <AdminPageHeader
        title={skill.customer?.fullName ?? "Khách"}
        description={`${skill.customer?.phone ?? ""} · ${sport}: ${skill.levelLabel}, ${skill.verified ? "đã xác nhận" : "khách tự khai"}${skill.assessmentRequestedAt ? `, xin đánh giá lại lúc ${formatDateTime(skill.assessmentRequestedAt)}` : ""}.`}
      />
      <SkillAssessForm skill={skill} levels={list.levels} sports={list.sports} />

      <section aria-label="Lịch sử" className="rounded-3xl bg-background p-5 md:p-8">
        <h2 className="mb-3 text-lg font-semibold">Lịch sử đổi trình độ</h2>
        {history.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có thay đổi nào.</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {history.items.map((item, index) => (
              <li key={index} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>
                  {levelLabel(item.fromLevel)} → {levelLabel(item.toLevel)}
                  {item.note ? ` · ${item.note}` : ""}
                </span>
                <span className="text-muted-foreground">
                  {item.source === "staff" ? "Nhân viên" : "Khách tự khai"} ·{" "}
                  {formatDateTime(item.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
