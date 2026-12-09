import type { Metadata } from "next";
import { StatusPill } from "@/features/admin/components/list-ui";
import { AdminPageHeader } from "@/features/admin/components/page-header";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { loadAdminFund } from "@/features/fund/load";
import { idParam } from "@/features/warehouse/load";
import { FUND_STATUS } from "@/types/fund";

export const metadata: Metadata = { title: "Chi tiết quỹ" };

const CONTRIBUTION = { pending: "Chờ xác nhận", confirmed: "Đã xác nhận", rejected: "Bị từ chối" };
const MEMBER = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã từ chối" } as Record<
  string,
  string
>;

export default async function FundAdminDetailPage({ params }: PageProps<"/admin/funds/[id]">) {
  const id = idParam((await params).id);
  const fund = await loadAdminFund((api, token) => api.adminGet(token, id));
  return (
    <>
      <AdminPageHeader
        title={fund.title}
        description={`Mã ${fund.code} · trưởng nhóm ${fund.leaderName} (${fund.leaderPhone ?? "chưa có số"}) · tạo ${formatDateTime(fund.createdAt)}${fund.slotLabel ? ` · ${fund.slotLabel}` : ""}`}
      />
      <section aria-label="Tổng quan" className="rounded-3xl bg-background p-5 md:p-8">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Tổng quan</h2>
          <StatusPill tone={fund.status === "collecting" ? "good" : "neutral"}>
            {FUND_STATUS[fund.status]}
          </StatusPill>
        </div>
        <p className="text-sm">
          Đã góp {formatMoney(fund.collectedAmount)} / {formatMoney(fund.targetAmount)} (
          {fund.progressPercent}%)
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Tài khoản nhận: {fund.bankAccountHolder} · {fund.bankAccountNumber} (BIN {fund.bankBin})
        </p>
        {fund.note && <p className="mt-3 text-sm text-muted-foreground">{fund.note}</p>}
      </section>

      <section aria-label="Thành viên" className="rounded-3xl bg-background p-5 md:p-8">
        <h2 className="mb-4 text-lg font-semibold">Thành viên xin vào ({fund.members.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-normal">Khách</th>
                <th className="py-2 pr-4 font-normal">Số điện thoại</th>
                <th className="py-2 pr-4 font-normal">Trạng thái</th>
                <th className="py-2 font-normal">Thời điểm</th>
              </tr>
            </thead>
            <tbody>
              {fund.members.map((member) => (
                <tr key={member.id} className="border-t">
                  <td className="py-2 pr-4">{member.name}</td>
                  <td className="py-2 pr-4">{member.phone}</td>
                  <td className="py-2 pr-4">{MEMBER[member.status] ?? member.status}</td>
                  <td className="py-2">
                    {member.requestedAt ? formatDateTime(member.requestedAt) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-label="Khoản góp" className="rounded-3xl bg-background p-5 md:p-8">
        <h2 className="mb-4 text-lg font-semibold">Khoản góp ({fund.contributions.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-normal">Người góp</th>
                <th className="py-2 pr-4 font-normal">Số tiền</th>
                <th className="py-2 pr-4 font-normal">Trạng thái</th>
                <th className="py-2 font-normal">Ngày gửi</th>
              </tr>
            </thead>
            <tbody>
              {fund.contributions.map((item) => (
                <tr key={item.id} className="border-t">
                  <td className="py-2 pr-4">{item.name}</td>
                  <td className="py-2 pr-4 tabular-nums">{formatMoney(item.amount)}</td>
                  <td className="py-2 pr-4">{CONTRIBUTION[item.status]}</td>
                  <td className="py-2">{formatDateTime(item.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
