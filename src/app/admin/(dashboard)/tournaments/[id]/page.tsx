import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import {
  MatchesPanel,
  RegistrationsPanel,
} from "@/features/tournament/components/tournament-panels";
import { TournamentForm } from "@/features/tournament/components/tournament-form";
import { loadAdminTournament } from "@/features/tournament/load";
import { idParam } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Giải đấu" };

export default async function EditTournamentPage({ params }: PageProps<"/admin/tournaments/[id]">) {
  const id = idParam((await params).id);
  const [tournament, registrations, matches, partners] = await Promise.all([
    loadAdminTournament((api, token) => api.adminGet(token, id)),
    loadAdminTournament((api, token) => api.registrations(token, id)),
    loadAdminTournament((api, token) => api.matches(token, id)),
    loadAdmin((api, token) => api.partners(token)),
  ]);
  const approved = registrations.items
    .filter((item) => item.status === "approved")
    .map((item) => ({ id: item.teamId, name: item.teamName ?? `Đội ${item.teamId}` }));

  return (
    <>
      <AdminPageHeader
        title={tournament.title}
        description="Sửa thông tin giải, duyệt đội đăng ký, xếp trận và nhập kết quả."
      />
      <TournamentForm tournament={tournament} partners={partners} />
      <RegistrationsPanel tournamentId={tournament.id} registrations={registrations.items} />
      <MatchesPanel tournamentId={tournament.id} teams={approved} matches={matches.items} />
    </>
  );
}
