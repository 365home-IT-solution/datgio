import type { Metadata } from "next";
import { loadAdmin, requirePlatformAdmin } from "@/features/admin/admin-api";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { TournamentForm } from "@/features/tournament/components/tournament-form";

export const metadata: Metadata = { title: "Thêm giải đấu" };

export default async function NewTournamentPage() {
  await requirePlatformAdmin();
  const partners = await loadAdmin((api, token) => api.partners(token));
  return (
    <>
      <AdminPageHeader
        title="Thêm giải đấu"
        description="Tạo giải ở trạng thái Nháp, kiểm tra xong thì chuyển sang Đang mở đăng ký."
      />
      <TournamentForm tournament={null} partners={partners} />
    </>
  );
}
