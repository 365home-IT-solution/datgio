import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { CopyButton } from "@/components/site/copy-button";
import { TeamChat } from "@/features/team/components/team-chat";
import { TeamPeople } from "@/features/team/components/team-people";
import { TeamJoinButton, TeamPendingActions } from "@/features/team/components/team-hub-forms";
import { loadTeam } from "@/features/team/load";

export const metadata: Metadata = {
  title: "Nhóm",
  robots: { index: false, follow: false },
};

/** Trang nhóm: thành viên xem danh sách và chat, trưởng nhóm quản lý, người ngoài xem trước và xin vào */
export default function TeamPage({ params }: PageProps<"/teams/[code]">) {
  return (
    <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
      <Team params={params} />
    </Suspense>
  );
}

async function Team({ params }: { params: PageProps<"/teams/[code]">["params"] }) {
  const code = (await params).code.toUpperCase();
  const team = await loadTeam((api, token) => api.get(token, code));
  const isMember = team.myStatus === "leader" || team.myStatus === "approved";
  const [share, chat] = isMember
    ? await loadTeam((api, token) =>
        Promise.all([api.share(token, code), api.messages(token, code)]),
      )
    : [null, null];

  return (
    <PageFrame
      trail={[
        { name: "Đội nhóm", path: routes.teams },
        { name: team.name, path: routes.team(team.code) },
      ]}
      title={team.name}
      description={
        team.description ?? `Trưởng nhóm ${team.leaderName} · ${team.memberCount} thành viên`
      }
    >
      <div className="mt-8 flex flex-col gap-8">
        {isMember && share ? (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-sm">
              <span>
                Mã nhóm <strong className="tracking-widest">{share.code}</strong>
              </span>
              <CopyButton value={share.shareText} label="lời mời vào nhóm" />
            </div>
            <TeamPeople team={team} />
            <TeamChat code={team.code} initial={chat?.items ?? []} />
          </>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-2xl border p-5">
            <p className="text-sm text-muted-foreground">
              Trưởng nhóm {team.leaderName} · {team.memberCount} thành viên
            </p>
            {team.myStatus === "pending" && (
              <>
                <p className="text-sm">Yêu cầu của bạn đang chờ trưởng nhóm duyệt.</p>
                <TeamPendingActions code={team.code} kind="pending" />
              </>
            )}
            {team.myStatus === "invited" && (
              <>
                <p className="text-sm">Bạn được mời vào nhóm này.</p>
                <TeamPendingActions code={team.code} kind="invited" />
              </>
            )}
            {team.myStatus === "rejected" && (
              <p className="text-sm text-muted-foreground">
                Trưởng nhóm đã từ chối yêu cầu của bạn.
              </p>
            )}
            {(team.myStatus === null || team.myStatus === "declined") && (
              <TeamJoinButton code={team.code} />
            )}
          </div>
        )}
      </div>
    </PageFrame>
  );
}
