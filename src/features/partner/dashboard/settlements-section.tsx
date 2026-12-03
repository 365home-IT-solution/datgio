"use client";

import { useEffect, useState } from "react";
import { loadPartnerSettlements } from "@/features/partner/payment-actions";
import type { CourtSettlement } from "@/types/admin";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/**
 * Đối soát hoa hồng theo tháng của đối tác (chỉ xem): doanh thu ròng, tỉ lệ trong hợp đồng và số hoa hồng phải trả nền
 * tảng. Nền tảng lập bảng sau mỗi tháng và xác nhận khi đã thu.
 */
export function SettlementsSection() {
  const [items, setItems] = useState<CourtSettlement[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void loadPartnerSettlements()
      .then((result) => {
        if (result.ok) setItems(result.items);
        else setError(result.message);
      })
      .catch(() => setError("Không tải được đối soát hoa hồng."));
  }, []);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="settlements">
      <div className="flex flex-col gap-1">
        <h2 id="settlements" className="text-2xl font-semibold tracking-tight">
          Đối soát hoa hồng
        </h2>
        <p className="text-muted-foreground">
          Hoa hồng nền tảng thu theo tháng: doanh thu ròng (thực thu trừ hoàn tiền) nhân tỉ lệ trong
          hợp đồng.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : items === null ? (
        <p className="text-sm text-muted-foreground">Đang tải...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có bảng đối soát nào.</p>
      ) : (
        <ul className="divide-y rounded-2xl border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium tabular-nums">Tháng {item.month}</p>
                <p className="text-muted-foreground">
                  {item.orderCount} đơn · doanh thu ròng {money(item.netRevenue)} ·{" "}
                  {item.commissionRate}%
                </p>
                {item.adjustmentAmount !== 0 && (
                  <p className="text-xs text-muted-foreground">
                    Điều chỉnh {money(item.adjustmentAmount)}
                    {item.adjustmentNote ? `: ${item.adjustmentNote}` : ""}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="font-medium tabular-nums">{money(item.amountDue)}</p>
                <p className="text-xs text-muted-foreground">
                  {item.status === "paid" ? "Đã thu" : "Chờ thu"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
