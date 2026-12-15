import { env } from "@/config/env";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime } from "@/features/admin/format";
import { AdminCancelOpenMatch } from "@/features/open-match/components/open-match-actions";
import { MatchFacts } from "@/features/open-match/components/match-summary";
import { loadAdminOpenMatch } from "@/features/open-match/load";
import { OPEN_MATCH_STATUS, SKILL_LABELS } from "@/types/open-match";

export const metadata: Metadata = { title: "Chi tiết kèo" };

export default async function OpenMatchDetailPage({
  params,
}: PageProps<"/admin/open-matches/[id]">) {
  // Tính năng kèo đang tắt: trang không tồn tại
  if (!env.openMatchEnabled) notFound();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const match = await loadAdminOpenMatch((api, token) => api.adminGet(token, id));
  const status = OPEN_MATCH_STATUS[match.status];
  return (
    <>
      <AdminPageHeader
        title={`Kèo của ${match.hostName ?? "khách"}`}
        description={`${status.label}. Mở lúc ${formatDateTime(match.createdAt)}, số điện thoại chủ kèo ${match.hostPhone ?? "-"}.`}
      />
      <section className="rounded-3xl bg-background p-5 md:p-8">
        <MatchFacts match={match} />
        {match.hostSkillLevel && (
          <p className="mt-3 text-sm text-muted-foreground">
            Trình độ chủ kèo: {SKILL_LABELS[match.hostSkillLevel] ?? match.hostSkillLevel}
          </p>
        )}
        {match.note && <p className="mt-3 text-sm">{match.note}</p>}
        {(match.status === "open" || match.status === "full") && (
          <div className="mt-5">
            <AdminCancelOpenMatch matchId={match.id} />
          </div>
        )}
      </section>

      <section aria-label="Người đã ghép" className="rounded-3xl bg-background p-5 md:p-8">
        <h2 className="mb-3 text-lg font-semibold">Người đã ghép</h2>
        {match.participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có ai vào kèo.</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {match.participants.map((item) => (
              <li key={item.customerId} className="flex justify-between gap-3 py-2.5">
                <span>{item.fullName ?? "Khách"}</span>
                <span className="text-muted-foreground">
                  {item.skillLevel ? (SKILL_LABELS[item.skillLevel] ?? item.skillLevel) : ""}
                  {" · "}
                  {formatDateTime(item.joinedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
