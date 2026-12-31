import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  EmptyRows,
  ListCard,
  type PillTone,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import type { AdminPromotion } from "@/types/admin";

export const metadata: Metadata = { title: "Khuyến mãi trên website" };

const STATUS: Record<AdminPromotion["status"], { label: string; tone: PillTone }> = {
  running: { label: "Đang chạy", tone: "good" },
  upcoming: { label: "Sắp diễn ra", tone: "warn" },
  expired: { label: "Hết hạn", tone: "neutral" },
  exhausted: { label: "Hết lượt", tone: "neutral" },
  inactive: { label: "Đã tắt", tone: "bad" },
};

const COLS = "md:grid-cols-[8rem_minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1fr)_7rem_7rem]";

const date = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));

/**
 * Khuyến mãi (chỉ đọc): các mã giảm giá và việc mã có hiện ở trang `/khuyen-mai/` của khách hay không. Mã riêng cho
 * một khách, mã độc quyền, mã hết hạn hoặc hết lượt không hiện công khai.
 */
export default async function PromotionsPage() {
  const items = await loadAdmin((api, token) => api.promotions(token));
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Khuyến mãi trên website</h1>
        <p className="text-sm text-muted-foreground">
          Mã giảm giá của hệ thống. Cột &quot;Hiện ở website&quot; cho biết mã có xuất hiện ở trang
          Khuyến mãi của khách hay không.
        </p>
      </section>

      <ListCard label="Khuyến mãi">
        <TableHead
          cols={COLS}
          labels={["Mã", "Tên", "Giảm", "Thời gian", "Trạng thái", "Hiện ở website"]}
        />
        {items.length === 0 ? (
          <EmptyRows>Chưa có mã khuyến mãi nào.</EmptyRows>
        ) : (
          items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="truncate font-mono text-sm font-semibold">{item.code}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.name}
                {item.courtName ? ` · ${item.courtName}` : ""}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.type === "percentage" ? `${item.value}%` : formatMoney(item.value)}
              </span>
              <span className="hidden text-sm text-muted-foreground tabular-nums md:block">
                {date(item.startAt)}
                {item.endAt ? ` - ${date(item.endAt)}` : " - không hạn"}
                {item.usageLimit !== null && ` · ${item.usedCount}/${item.usageLimit} lượt`}
              </span>
              <span>
                <StatusPill tone={STATUS[item.status].tone}>{STATUS[item.status].label}</StatusPill>
              </span>
              <span className="hidden text-sm md:block">{item.listed ? "Có" : "Không"}</span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
