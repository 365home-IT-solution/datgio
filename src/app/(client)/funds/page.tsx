import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { FundCreateForm } from "@/features/fund/components/fund-create-form";
import { loadFund } from "@/features/fund/load";
import { getPublicPricing } from "@/services/backend/catalog";
import { teamApi } from "@/services/backend/team";
import { FUND_STATUS, type FundSummary } from "@/types/fund";

export const metadata: Metadata = { title: "Quỹ nhóm" };

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Quỹ nhóm góp tiền đặt sân: quỹ tôi làm trưởng nhóm, quỹ đã tham gia, tạo quỹ mới (như BookingFund của 365sport) */
export default function FundsPage() {
  return (
    <PageFrame
      trail={[{ name: "Quỹ nhóm", path: routes.funds }]}
      title="Quỹ nhóm"
      description="Cả nhóm góp tiền đặt sân: chuyển khoản theo mã QR, trưởng nhóm xác nhận từng khoản."
    >
      <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
        <Funds />
      </Suspense>
    </PageFrame>
  );
}

async function Funds() {
  const [funds, teams] = await loadFund(async (api, token) => {
    const mine = await api.mine(token);
    const groups = await teamApi.mine(token).catch(() => ({ items: [] }));
    return [mine, groups] as const;
  });
  const courts = await getPublicPricing();

  const list = (title: string, items: FundSummary[]) =>
    items.length > 0 && (
      <section aria-label={title}>
        <h2 className="text-xl font-semibold">{title}</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {items.map((fund) => (
            <li key={fund.id} className="rounded-2xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{fund.title}</p>
                <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  {FUND_STATUS[fund.status]}
                </span>
              </div>
              {fund.slotLabel && (
                <p className="mt-1 text-sm text-muted-foreground">{fund.slotLabel}</p>
              )}
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary" style={{ width: `${fund.progressPercent}%` }} />
              </div>
              <p className="mt-1 text-sm">
                {money(fund.collectedAmount)} / {money(fund.targetAmount)} ({fund.progressPercent}%)
              </p>
              <Button asChild variant="outline" size="sm" className="mt-3 rounded-xl">
                <Link prefetch={false} href={routes.fund(fund.code)}>
                  Xem quỹ
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="mt-8 flex flex-col gap-8">
      {list("Quỹ tôi làm trưởng nhóm", funds.led)}
      {list("Quỹ tôi đã tham gia", funds.joined)}
      <FundCreateForm
        courts={courts.map((court) => ({ id: court.id, name: court.name }))}
        teams={teams.items.map((team) => ({ code: team.code, name: team.name }))}
      />
    </div>
  );
}
