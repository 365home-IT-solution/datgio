import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { getAllCourts } from "@/features/court/all-courts";
import { CourtCard } from "@/features/court/components/court-card";
import { PageFrame } from "@/features/court/components/page-frame";
import { ratingApi } from "@/services/backend/court-rating";

export const metadata: Metadata = {
  title: "Sân yêu thích",
  robots: { index: false, follow: false },
};

async function Favorites() {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Đăng nhập để xem các sân bạn đã lưu.</p>
        <Button asChild className="mt-4 rounded-xl">
          <Link href={routes.login}>Đăng nhập</Link>
        </Button>
      </div>
    );
  }
  const [saved, all] = await Promise.all([
    ratingApi.wishlist(token).catch(() => null),
    getAllCourts(),
  ]);
  if (!saved) {
    return (
      <p className="mt-8 text-muted-foreground">Không tải được danh sách. Vui lòng thử lại.</p>
    );
  }
  if (saved.items.length === 0) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Bạn chưa lưu sân nào.</p>
        <Button asChild variant="outline" className="mt-4 rounded-xl">
          <Link href={routes.sports}>Tìm sân</Link>
        </Button>
      </div>
    );
  }
  const courts = new Map(all.courts.map((court) => [court.id, court]));
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {saved.items.map((item) => {
        const court = courts.get(item.courtId);
        return (
          <li key={item.courtId}>
            <CourtCard
              court={
                court ?? {
                  id: item.courtId,
                  name: item.name,
                  slug: item.slug,
                  shortDescription: null,
                  provinceName: null,
                  wardName: null,
                  address: item.address,
                  unitCount: 0,
                  priceFrom: null,
                  coverUrl: null,
                }
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Trang Yêu thích (như /yeu-thich của 365sport). */
export default function FavoritesPage() {
  return (
    <PageFrame
      trail={[{ name: "Sân yêu thích", path: routes.favorites }]}
      title="Sân yêu thích"
      description="Các sân bạn đã lưu để xem lại."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Favorites />
      </Suspense>
    </PageFrame>
  );
}
