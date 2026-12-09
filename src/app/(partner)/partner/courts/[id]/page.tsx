import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { CourtEditForm } from "@/features/partner/portal/court-edit-form";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";
import { BackendError } from "@/services/backend/client";

export const metadata: Metadata = { title: "Sửa sân" };

async function Edit({ params }: Pick<PageProps<"/partner/courts/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const result = await loadPortal((api, token) => api.court(token, id)).catch((error) => {
    if (error instanceof BackendError && error.status === 404) notFound();
    throw error;
  });
  if (result.locked) return <PortalPage title="Sửa sân" locked />;
  return (
    <PortalPage title={result.data.name} description="Sửa thông tin, khung giờ và giá của sân.">
      <Link prefetch={false} href={routes.partnerCourts} className="text-sm underline">
        Quay lại Sân của tôi
      </Link>
      <CourtEditForm court={result.data} />
    </PortalPage>
  );
}

export default function Page({ params }: PageProps<"/partner/courts/[id]">) {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Edit params={params} />
    </Suspense>
  );
}
