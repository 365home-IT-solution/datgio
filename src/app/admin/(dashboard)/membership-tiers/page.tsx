import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { TierDialog } from "@/features/admin/components/tier-dialog";
import { formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Hạng thành viên" };

const COLS = "md:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)_6rem_6rem]";

/**
 * Hạng thành viên (như MembershipTierResource của 365sport): khách vào hạng thấp nhất khi đăng ký, mỗi đơn đủ tiền cộng vào
 * tổng chi tiêu và tự lên hạng; mỗi lần vào hạng khách nhận một mã giảm giá riêng theo cấu hình của hạng.
 */
export default async function MembershipTiersPage() {
  const tiers = await loadAdmin((api, token) => api.membershipTiers(token));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Hạng thành viên</h1>
          <p className="text-sm text-muted-foreground">
            Cứ 10.000đ chi tiêu được 1 điểm; 100 điểm đổi được mã giảm 10.000đ. Điểm của từng khách
            xem ở hồ sơ khách.
          </p>
        </div>
        <TierDialog tier={null} />
      </section>

      <ListCard label="Hạng thành viên">
        <TableHead
          cols={COLS}
          labels={["Hạng", "Chi tiêu từ", "Mã cấp khi vào hạng", "Khách", ""]}
        />
        {tiers.length === 0 ? (
          <EmptyRows>Chưa có hạng nào. Thêm hạng có mức chi tiêu 0 làm hạng mặc định.</EmptyRows>
        ) : (
          tiers.map((tier) => (
            <TableRow key={`${tier.id}-${tier.name}-${tier.minSpending}`} cols={COLS}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium" style={{ color: tier.color }}>
                  {tier.name}
                </span>
                {!tier.isActive && <StatusPill tone="neutral">Tắt</StatusPill>}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(tier.minSpending)}
              </span>
              <span className="hidden truncate text-sm md:block">
                {tier.welcomeCoupon.value > 0
                  ? tier.welcomeCoupon.type === "percentage"
                    ? `Giảm ${tier.welcomeCoupon.value}%`
                    : `Giảm ${formatMoney(tier.welcomeCoupon.value)}`
                  : "Không cấp mã"}
              </span>
              <span className="hidden text-sm md:block">{tier.customers}</span>
              <span className="flex justify-end">
                <TierDialog tier={tier} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
