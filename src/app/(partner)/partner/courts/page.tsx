import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";

export const metadata: Metadata = { title: "Sân của tôi" };

async function Courts() {
  const result = await loadPortal((api, token) => api.courts(token));
  if (result.locked) return <PortalPage title="Sân của tôi" locked />;
  const courts = result.data.items;
  return (
    <PortalPage title="Sân của tôi" description="Sửa thông tin, khung giờ và giá của từng sân.">
      {courts.length === 0 ? (
        <p className="rounded-2xl border p-6 text-muted-foreground">
          Chưa có sân nào gắn với tài khoản này.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courts.map((court) => (
            <li key={court.id} className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
              <h2 className="font-semibold">{court.name}</h2>
              {court.address && <p className="text-sm text-muted-foreground">{court.address}</p>}
              <p className="text-sm">
                {court.unitCount} sân chơi · {court.isActive ? "Đang hiển thị" : "Đang ẩn"}
              </p>
              <p className="mt-auto flex gap-4 pt-2 text-sm">
                <Link prefetch={false} href={routes.partnerCourt(court.id)} className="underline">
                  Sửa sân
                </Link>
                <Link
                  prefetch={false}
                  href={`${routes.partnerCalendar}?court=${court.id}`}
                  className="underline"
                >
                  Xem lịch
                </Link>
                {court.isActive && (
                  <Link prefetch={false} href={routes.court(court.slug)} className="underline">
                    Trang công khai
                  </Link>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </PortalPage>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Courts />
    </Suspense>
  );
}
