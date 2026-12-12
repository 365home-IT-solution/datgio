"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { Button } from "@/components/ui/button";
import { redeemPoints } from "@/features/account/points-actions";
import type { MyPoints } from "@/services/backend/account";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Thẻ hạng thành viên: tên hạng, tổng chi tiêu và thanh tiến độ lên hạng kế tiếp */
function MembershipCard({ membership }: { membership: NonNullable<MyPoints["membership"]> }) {
  const { tier, next, totalSpending } = membership;
  if (!tier && !next) return null;
  const percent = next
    ? Math.min(100, Math.round((totalSpending / Math.max(1, next.minSpending)) * 100))
    : 100;
  return (
    <div
      className="mb-5 rounded-2xl border p-4"
      style={tier ? { borderColor: tier.color } : undefined}
    >
      <p className="text-xs text-muted-foreground">Hạng thành viên</p>
      <p className="text-lg font-semibold" style={tier ? { color: tier.color } : undefined}>
        {tier?.name ?? "Chưa có hạng"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        Đã chi tiêu {money(totalSpending)}
      </p>
      {next ? (
        <>
          <div
            role="progressbar"
            aria-label={`Tiến độ lên hạng ${next.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Còn {money(next.remaining)} nữa để lên hạng {next.name}.
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Bạn đang ở hạng cao nhất.</p>
      )}
    </div>
  );
}

/**
 * Điểm thưởng của khách (như ví điểm của 365sport): số dư, cách tích điểm và đổi điểm lấy mã giảm giá riêng dùng một lần.
 * Mã vừa đổi hiện ngay để sao chép; mã cũng nằm trong danh sách mã của khách khi đặt sân.
 */
export function PointsCard({ points }: { points: MyPoints }) {
  const { rules } = points;
  const [amount, setAmount] = useState(String(rules.minRedeemPoints));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState<{ code: string; value: number } | null>(null);

  const redeem = async () => {
    setBusy(true);
    setError("");
    setCode(null);
    const result = await redeemPoints(Number(amount)).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không đổi được điểm. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setCode({ code: result.coupon.code, value: result.coupon.value });
  };

  return (
    <div className="mt-5 border-t pt-4">
      {points.membership && <MembershipCard membership={points.membership} />}
      <h3 className="font-semibold">Điểm thưởng</h3>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{points.balance} điểm</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Cứ {money(rules.earnVndPerPoint)} chi tiêu được 1 điểm. 1 điểm đổi được{" "}
        {money(rules.pointValueVnd)}, đổi tối thiểu {rules.minRedeemPoints} điểm, mã dùng trong{" "}
        {rules.couponDays} ngày.
      </p>
      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void redeem();
        }}
      >
        <input
          aria-label="Số điểm muốn đổi"
          inputMode="numeric"
          value={amount}
          onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
          className="h-10 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm"
        />
        <Button
          type="submit"
          disabled={
            busy || Number(amount) < rules.minRedeemPoints || Number(amount) > points.balance
          }
          className="h-10 rounded-xl"
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Đổi
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {code && (
        <div role="status" className="mt-3 rounded-xl bg-muted p-3 text-sm">
          <p>Mã giảm {money(code.value)}, dùng một lần:</p>
          <p className="mt-1 flex items-center gap-2 font-semibold">
            {code.code}
            <CopyButton value={code.code} label="mã giảm giá" />
          </p>
        </div>
      )}
      {points.transactions.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
          {points.transactions.slice(0, 5).map((tx) => (
            <li key={tx.id} className="flex justify-between gap-2">
              <span className="truncate">{tx.note ?? tx.type}</span>
              <span className="shrink-0 tabular-nums">
                {tx.points > 0 ? `+${tx.points}` : tx.points}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
