import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtPromotionRowActions } from "@/features/admin/components/court-promotion-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import type { CourtPromotion } from "@/types/admin";

export const metadata: Metadata = { title: "Khuyến mãi" };

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang bật" },
  { value: "inactive", label: "Đang tắt" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_7rem_minmax(0,1.2fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const TYPE: Record<CourtPromotion["type"], string> = {
  percentage: "Giảm",
  fixed: "Giảm",
  increase_percentage: "Tăng",
  increase_fixed: "Tăng",
};

const valueText = (promotion: CourtPromotion) =>
  `${TYPE[promotion.type]} ${
    promotion.type.endsWith("percentage") ? `${promotion.value}%` : formatMoney(promotion.value)
  }`;

/**
 * Khuyến mãi theo khung giờ (Promotion của 365sport): giảm hoặc tăng giá theo % hoặc tiền trong khoảng ngày, gắn vào
 * các khung giờ của sân chơi. Tính tự động khi khách đặt sân.
 */
export default async function CourtPromotionsPage({
  searchParams,
}: PageProps<"/admin/court-promotions">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const { items } = await loadAdmin((api, token) => api.courtPromotions(token, { status }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Khuyến mãi</h1>
          <p className="text-sm text-muted-foreground">
            Giảm giá theo khung giờ, tự tính khi khách đặt. Thứ tự áp: khuyến mãi, giảm khi đặt
            nhiều khung, rồi mã giảm giá; đặt cả ngày thì chỉ giảm cả ngày.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminCourtPromotionNew}>
            <Plus aria-hidden />
            Thêm khuyến mãi
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách khuyến mãi"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href:
                item.value === "all"
                  ? routes.adminCourtPromotions
                  : `${routes.adminCourtPromotions}?status=${item.value}`,
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Tên", "Mức", "Phạm vi và hạn", "Trạng thái", "Thao tác"]}
        />
        {items.length === 0 ? (
          <EmptyRows>
            {status === "all" ? "Chưa có khuyến mãi nào." : "Không có khuyến mãi nào khớp bộ lọc."}
          </EmptyRows>
        ) : (
          items.map((promotion) => (
            <TableRow key={promotion.id} cols={COLS}>
              <span className="min-w-0">
                <Link
                  prefetch={false}
                  href={routes.adminCourtPromotion(promotion.id)}
                  className="block truncate text-sm font-medium underline-offset-2 hover:underline"
                >
                  {promotion.name}
                </Link>
                {promotion.labelClient && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {promotion.labelClient}
                  </span>
                )}
                <span className="mt-1 block md:hidden">
                  <StatusPill tone={promotion.isActive ? "good" : "neutral"}>
                    {promotion.isActive ? "Đang bật" : "Đang tắt"}
                  </StatusPill>
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">{valueText(promotion)}</span>
              <span className="hidden min-w-0 text-sm md:block">
                <span className="block truncate">
                  {promotion.courtName ?? "Chưa gắn sân"} · {promotion.slotCount} khung
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatDateTime(promotion.startAt)} - {formatDateTime(promotion.endAt)}
                </span>
              </span>
              <span className="hidden md:block">
                <StatusPill tone={promotion.isActive ? "good" : "neutral"}>
                  {promotion.isActive ? "Đang bật" : "Đang tắt"}
                </StatusPill>
              </span>
              <CourtPromotionRowActions
                id={promotion.id}
                name={promotion.name}
                isActive={promotion.isActive}
              />
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
