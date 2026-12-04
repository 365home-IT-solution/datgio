import type { Metadata } from "next";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { CoachForm } from "@/features/coach/components/coach-form";
import { loadCoachCourts, loadCoaches } from "@/features/coach/load";
import { idParam } from "@/features/warehouse/load";

export const metadata: Metadata = { title: "Huấn luyện viên" };

export default async function EditCoachPage({ params }: PageProps<"/admin/coaches/[id]">) {
  const id = idParam((await params).id);
  const [coach, courts] = await Promise.all([
    loadCoaches((api, token) => api.get(token, id)),
    loadCoachCourts(),
  ]);
  return (
    <>
      <AdminPageHeader title={coach.name} description="Sửa hồ sơ và giá thuê theo giờ." />
      <CoachForm coach={coach} courts={courts} />
    </>
  );
}
