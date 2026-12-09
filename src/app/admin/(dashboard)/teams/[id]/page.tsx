import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { StatusPill } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { loadAdminTeam } from "@/features/team/load";
import { idParam } from "@/features/warehouse/load";
import { TEAM_MEMBER_STATUS } from "@/types/team";

export const metadata: Metadata = { title: "Chi tiết nhóm" };

export default async function TeamAdminDetailPage({ params }: PageProps<"/admin/teams/[id]">) {
  const id = idParam((await params).id);
  const team = await loadAdminTeam((api, token) => api.adminGet(token, id));
  return (
    <>
      <AdminPageHeader
        title={team.name}
        description={`Mã ${team.code} · trưởng nhóm ${team.leaderName} (${team.leaderPhone ?? "chưa có số"}) · tạo ${formatDateTime(team.createdAt)}${team.disbandedAt ? ` · giải tán ${formatDateTime(team.disbandedAt)}` : ""}`}
      />
      <section aria-label="Thành viên" className="rounded-3xl bg-background p-5 md:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Thành viên và yêu cầu</h2>
          <StatusPill tone={team.status === "active" ? "good" : "neutral"}>
            {team.status === "active" ? "Hoạt động" : "Đã giải tán"}
          </StatusPill>
        </div>
        {team.description && (
          <p className="mb-4 text-sm text-muted-foreground">{team.description}</p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-normal">Khách</th>
                <th className="py-2 pr-4 font-normal">Số điện thoại</th>
                <th className="py-2 pr-4 font-normal">Trạng thái</th>
                <th className="py-2 font-normal">Thời điểm</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t">
                <td className="py-2 pr-4">{team.leaderName}</td>
                <td className="py-2 pr-4">{team.leaderPhone}</td>
                <td className="py-2 pr-4">Trưởng nhóm</td>
                <td className="py-2">{formatDateTime(team.createdAt)}</td>
              </tr>
              {team.members.map((member) => (
                <tr key={member.memberId} className="border-t">
                  <td className="py-2 pr-4">{member.name}</td>
                  <td className="py-2 pr-4">{member.phone}</td>
                  <td className="py-2 pr-4">{TEAM_MEMBER_STATUS[member.status]}</td>
                  <td className="py-2">{formatDateTime(member.decidedAt ?? member.requestedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
