import { env } from "@/config/env";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { OpenMatchActions } from "@/features/open-match/components/open-match-actions";
import { MatchFacts } from "@/features/open-match/components/match-summary";
import { loadOpenMatch } from "@/features/open-match/load";
import { OPEN_MATCH_STATUS, SKILL_LABELS } from "@/types/open-match";

export const metadata: Metadata = {
  title: "Chi tiết kèo",
  robots: { index: false, follow: false },
};

/** Chi tiết một kèo: thông tin, người đã ghép, nút vào, rời hoặc huỷ kèo */
export default function OpenMatchPage({ params }: PageProps<"/open-matches/[id]">) {
  // Tính năng kèo đang tắt: trang không tồn tại
  if (!env.openMatchEnabled) notFound();
  return (
    <PageFrame
      trail={[
        { name: "Tìm bạn chơi", path: routes.openMatches },
        { name: "Chi tiết kèo", path: routes.openMatches },
      ]}
      title="Chi tiết kèo"
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Detail params={params} />
      </Suspense>
    </PageFrame>
  );
}

async function Detail({ params }: { params: PageProps<"/open-matches/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const { match, customerId } = await loadOpenMatch(async (api, token, customerId) => ({
    match: await api.get(token, id),
    customerId,
  }));
  const role =
    match.hostId === customerId
      ? "host"
      : match.participants.some((item) => item.customerId === customerId)
        ? "joined"
        : "other";
  const status = OPEN_MATCH_STATUS[match.status];
  const canJoin = match.status === "open";

  return (
    <div className="mt-8 max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="text-lg font-semibold">Kèo của {match.hostName ?? "một người chơi"}</p>
        <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{status.label}</span>
      </div>
      <MatchFacts match={match} />
      {match.hostSkillLevel && (
        <p className="mt-3 text-sm text-muted-foreground">
          Trình độ chủ kèo: {SKILL_LABELS[match.hostSkillLevel] ?? match.hostSkillLevel}
        </p>
      )}
      {match.note && <p className="mt-3 text-sm">{match.note}</p>}

      <section aria-label="Người đã ghép" className="mt-6">
        <h2 className="font-semibold">Người đã ghép</h2>
        {match.participants.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Chưa có ai vào kèo.</p>
        ) : (
          <ul className="mt-2 divide-y rounded-2xl border text-sm">
            {match.participants.map((item) => (
              <li key={item.customerId} className="flex justify-between gap-3 px-4 py-2.5">
                <span>{item.fullName ?? "Người chơi"}</span>
                <span className="text-muted-foreground">
                  {item.skillLevel ? (SKILL_LABELS[item.skillLevel] ?? item.skillLevel) : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6">
        {match.status === "cancelled" || match.status === "expired" ? (
          <p className="text-sm text-muted-foreground">Kèo này không còn hoạt động.</p>
        ) : (
          <OpenMatchActions matchId={match.id} role={role} canJoin={canJoin} />
        )}
        {role === "other" && match.status === "full" && (
          <p className="text-sm text-muted-foreground">Kèo đã đủ người.</p>
        )}
      </div>
    </div>
  );
}
