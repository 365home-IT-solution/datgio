import { env } from "@/config/env";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { OpenMatchForm } from "@/features/open-match/components/open-match-form";
import { loadOpenMatch } from "@/features/open-match/load";

export const metadata: Metadata = {
  title: "Mở kèo",
  robots: { index: false, follow: false },
};

/** Mở kèo cho một đơn đã thanh toán của khách (`?booking=<id đơn>`) */
export default function NewOpenMatchPage({ searchParams }: PageProps<"/open-matches/new">) {
  // Tính năng kèo đang tắt: trang không tồn tại
  if (!env.openMatchEnabled) notFound();
  return (
    <PageFrame
      trail={[
        { name: "Tìm bạn chơi", path: routes.openMatches },
        { name: "Mở kèo", path: routes.openMatches },
      ]}
      title="Mở kèo tìm bạn chơi"
      description="Đơn đã thanh toán còn thiếu người? Mở kèo để người chơi khác xin ghép cùng."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <NewForm searchParams={searchParams} />
      </Suspense>
    </PageFrame>
  );
}

async function NewForm({
  searchParams,
}: {
  searchParams: PageProps<"/open-matches/new">["searchParams"];
}) {
  const raw = (await searchParams).booking;
  const bookingId = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(bookingId) || bookingId <= 0) notFound();
  // Tính năng tắt thì 404 (status luôn trả 200, nên kiểm tra cờ ở đây)
  const enabled = await loadOpenMatch(async (api, token) => (await api.status(token)).enabled);
  if (!enabled) redirect(routes.account);
  return <OpenMatchForm bookingId={bookingId} />;
}
