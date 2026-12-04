import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { TeamHubForms, TeamPendingActions } from "@/features/team/components/team-hub-forms";
import { loadTeam } from "@/features/team/load";
import type { TeamPendingItem } from "@/types/team";

export const metadata: Metadata = {
  title: "Đội nhóm",
  robots: { index: false, follow: false },
};

/** Đội nhóm của tôi, lời mời và yêu cầu đang chờ (như ba tab Đội của bạn, Tham gia, Lời mời của app 365sport) */
export default function TeamsPage() {
  return (
    <PageFrame
      trail={[{ name: "Đội nhóm", path: routes.teams }]}
      title="Đội nhóm"
      description="Lập nhóm chơi chung, mời bạn theo số điện thoại hoặc chia sẻ mã nhóm để mọi người xin vào."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Teams />
      </Suspense>
    </PageFrame>
  );
}

async function Teams() {
  const [mine, requests, invitations] = await loadTeam((api, token) =>
    Promise.all([api.mine(token), api.requests(token), api.invitations(token)]),
  );

  const waiting = (title: string, items: TeamPendingItem[], kind: "pending" | "invited") =>
    items.length > 0 && (
      <section aria-label={title}>
        <h2 className="text-xl font-semibold">{title}</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.memberId} className="rounded-2xl border p-4">
              <p className="font-semibold">{item.team.name}</p>
              <p className="text-sm text-muted-foreground">
                Trưởng nhóm {item.team.leaderName} · {item.team.memberCount} thành viên
                {item.invitedBy ? ` · ${item.invitedBy} mời` : ""}
              </p>
              <div className="mt-3">
                <TeamPendingActions code={item.team.code} kind={kind} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="mt-8 flex flex-col gap-8">
      <TeamHubForms />

      {waiting("Lời mời vào nhóm", invitations.items, "invited")}
      {waiting("Yêu cầu đã gửi", requests.items, "pending")}

      <section aria-label="Đội của bạn">
        <h2 className="text-xl font-semibold">Đội của bạn</h2>
        {mine.items.length === 0 ? (
          <p className="mt-3 text-muted-foreground">Bạn chưa ở trong nhóm nào.</p>
        ) : (
          <ul className="mt-3 grid gap-4 lg:grid-cols-2">
            {mine.items.map((team) => (
              <li key={team.id} className="rounded-2xl border p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{team.name}</p>
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    {team.isLeader ? "Trưởng nhóm" : "Thành viên"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Mã {team.code} · {team.memberCount} thành viên
                  {team.pendingCount ? ` · ${team.pendingCount} yêu cầu chờ duyệt` : ""}
                </p>
                {team.description && <p className="mt-2 text-sm">{team.description}</p>}
                <Button asChild variant="outline" className="mt-4 rounded-xl">
                  <Link prefetch={false} href={routes.team(team.code)}>
                    Mở nhóm
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
