import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtCouponRowActions } from "@/features/admin/components/court-coupon-actions";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import type { CourtCoupon } from "@/types/admin";

export const metadata: Metadata = { title: "Mã giảm giá" };

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang bật" },
  { value: "inactive", label: "Đang tắt" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_7rem_minmax(0,1.3fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const APPLY: Record<CourtCoupon["applyType"], string> = {
  all_courts: "Mọi sân",
  specific_court: "Một sân",
  specific_slot: "Khung giờ của một sân",
};

const valueText = (coupon: CourtCoupon) =>
  coupon.type === "percentage" ? `${coupon.value}%` : formatMoney(coupon.value);

/** Mã giảm giá đặt sân (như Coupon của 365sport): giảm theo % hoặc số tiền, áp mọi sân, một sân hoặc khung giờ */
export default async function CourtCouponsPage({
  searchParams,
}: PageProps<"/admin/court-coupons">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const { items } = await loadAdmin((api, token) => api.courtCoupons(token, { status }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Mã giảm giá</h1>
          <p className="text-sm text-muted-foreground">
            Khách nhập mã khi đặt sân. Nhiều mã xếp phần trăm trước, tiền sau; mã đã dùng chỉ tắt
            được.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminCourtCouponNew}>
            <Plus aria-hidden />
            Thêm mã
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách mã giảm giá"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href:
                item.value === "all"
                  ? routes.adminCourtCoupons
                  : `${routes.adminCourtCoupons}?status=${item.value}`,
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Mã", "Giảm", "Phạm vi và hạn", "Trạng thái", "Thao tác"]}
        />
        {items.length === 0 ? (
          <EmptyRows>
            {status === "all" ? "Chưa có mã giảm giá nào." : "Không có mã nào khớp bộ lọc."}
          </EmptyRows>
        ) : (
          items.map((coupon) => (
            <TableRow key={coupon.id} cols={COLS}>
              <span className="min-w-0">
                <Link
                  prefetch={false}
                  href={routes.adminCourtCoupon(coupon.id)}
                  className="block truncate text-sm font-medium underline-offset-2 hover:underline"
                >
                  {coupon.code}
                </Link>
                <span className="block truncate text-xs text-muted-foreground">{coupon.name}</span>
                <span className="mt-1 block md:hidden">
                  <StatusPill tone={coupon.isActive ? "good" : "neutral"}>
                    {coupon.isActive ? "Đang bật" : "Đang tắt"}
                  </StatusPill>
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {valueText(coupon)}
                {coupon.maxDiscount ? (
                  <span className="block text-xs text-muted-foreground">
                    tối đa {formatMoney(coupon.maxDiscount)}
                  </span>
                ) : null}
              </span>
              <span className="hidden min-w-0 text-sm md:block">
                <span className="block truncate">
                  {APPLY[coupon.applyType]}
                  {coupon.courtName ? ` · ${coupon.courtName}` : ""}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {coupon.endAt ? `Đến ${formatDateTime(coupon.endAt)}` : "Không hết hạn"} · dùng{" "}
                  {coupon.usedCount}
                  {coupon.usageLimit ? `/${coupon.usageLimit}` : ""}
                </span>
              </span>
              <span className="hidden md:block">
                <StatusPill tone={coupon.isActive ? "good" : "neutral"}>
                  {coupon.isActive ? "Đang bật" : "Đang tắt"}
                </StatusPill>
              </span>
              <CourtCouponRowActions id={coupon.id} code={coupon.code} isActive={coupon.isActive} />
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
