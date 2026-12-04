import type { Metadata } from "next";
import Image from "next/image";
import { Suspense } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import {
  ContributeForm,
  ContributionList,
  FundJoin,
  LeaderTools,
} from "@/features/fund/components/fund-panels";
import { loadFund } from "@/features/fund/load";
import { TeamChat } from "@/features/team/components/team-chat";
import { FUND_STATUS } from "@/types/fund";

export const metadata: Metadata = { title: "Quỹ nhóm" };

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Chi tiết quỹ: tiến độ, tài khoản và QR chuyển khoản, biên lai, duyệt thành viên của trưởng nhóm, chat quỹ */
export default function FundPage({ params }: PageProps<"/funds/[code]">) {
  return (
    <Suspense fallback={<div className="mt-8 h-64" aria-hidden />}>
      <Fund params={params} />
    </Suspense>
  );
}

async function Fund({ params }: { params: PageProps<"/funds/[code]">["params"] }) {
  const code = (await params).code.toUpperCase();
  const { fund, messages } = await loadFund(async (api, token) => {
    const detail = await api.get(token, code);
    const approved = detail.isLeader || detail.membershipStatus === "approved";
    const chat = approved ? await api.messages(token, code) : { items: [] };
    return { fund: detail, messages: chat.items };
  });
  const approved = fund.isLeader || fund.membershipStatus === "approved";
  const collecting = fund.status === "collecting";

  return (
    <PageFrame
      trail={[
        { name: "Quỹ nhóm", path: routes.funds },
        { name: fund.title, path: routes.fund(fund.code) },
      ]}
      title={fund.title}
      description={`${FUND_STATUS[fund.status]} · trưởng nhóm ${fund.leaderName}${fund.teamName ? ` · nhóm ${fund.teamName}` : ""}`}
    >
      <div className="mt-8 flex flex-col gap-8">
        <section className="grid gap-3 rounded-2xl border p-5 text-sm">
          {fund.slotLabel && <p>Dự định đặt: {fund.slotLabel}</p>}
          {fund.note && <p className="whitespace-pre-line text-muted-foreground">{fund.note}</p>}
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${fund.progressPercent}%` }} />
          </div>
          <p>
            Đã góp {money(fund.collectedAmount)} / {money(fund.targetAmount)} (
            {fund.progressPercent}%)
          </p>
          <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
            Mã quỹ <span className="font-mono text-foreground">{fund.code}</span>
            <CopyButton value={fund.code} label="mã quỹ" />
          </p>
        </section>

        {!approved ? (
          <FundJoin code={fund.code} status={fund.membershipStatus} />
        ) : (
          <>
            {!fund.isLeader && collecting && (
              <section aria-label="Chuyển khoản" className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-2 rounded-2xl border p-4 text-sm">
                  <h2 className="font-semibold">Chuyển khoản vào tài khoản trưởng nhóm</h2>
                  <p>Số tài khoản: {fund.bankAccountNumber}</p>
                  <p>Chủ tài khoản: {fund.bankAccountHolder}</p>
                  <p className="text-xs text-muted-foreground">
                    Nội dung chuyển khoản: {fund.code}. QR điền sẵn số tiền còn thiếu của cả quỹ,
                    bạn đổi số tiền theo phần mình góp.
                  </p>
                  {fund.qrUrl && (
                    <Image
                      src={fund.qrUrl}
                      alt="Mã QR chuyển khoản góp quỹ"
                      width={240}
                      height={240}
                      unoptimized
                      className="rounded-xl border"
                    />
                  )}
                </div>
                <ContributeForm code={fund.code} />
              </section>
            )}

            <section aria-labelledby="contributions">
              <h2 id="contributions" className="mb-3 text-xl font-semibold">
                {fund.isLeader ? "Khoản góp của mọi người" : "Khoản góp của bạn"}
              </h2>
              <ContributionList
                code={fund.code}
                items={fund.contributions ?? []}
                isLeader={fund.isLeader}
                collecting={collecting}
              />
            </section>

            {fund.isLeader && (
              <section aria-labelledby="members">
                <h2 id="members" className="mb-3 text-xl font-semibold">
                  Thành viên
                </h2>
                <LeaderTools
                  code={fund.code}
                  members={fund.members ?? []}
                  collecting={collecting}
                />
              </section>
            )}

            <TeamChat code={fund.code} initial={messages} kind="fund" />
          </>
        )}
      </div>
    </PageFrame>
  );
}
