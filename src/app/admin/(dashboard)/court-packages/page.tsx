import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import {
  AddPlanButton,
  EditIcon,
  PackagePlanDialog,
  SellPackageDialog,
  SoldPackageActions,
} from "@/features/admin/components/court-package-admin";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { loadBoardFormData } from "@/features/admin/price-board-data";

export const metadata: Metadata = { title: "Gói nhiều buổi" };

const PLAN_COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_7rem_7rem_4rem]";
const SOLD_COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_7rem_5rem]";
const STATUSES = [
  { value: "valid", label: "Còn dùng" },
  { value: "used", label: "Hết buổi" },
  { value: "expired", label: "Hết hạn" },
  { value: "all", label: "Tất cả" },
] as const;

const CHANNELS = [
  { value: "all", label: "Mọi kênh" },
  { value: "online", label: "Khách tự mua" },
  { value: "admin", label: "Admin bán tay" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Gói nhiều buổi (PackagePlan và CustomerPackage của 365sport): gói bán sẵn theo chi nhánh hoặc một số sân chơi, bán gói cho
 * khách và theo dõi số buổi còn lại. Trừ buổi khi đặt sân làm ở bước sau.
 */
export default async function CourtPackagesPage({
  searchParams,
}: PageProps<"/admin/court-packages">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "valid";
  const channel = CHANNELS.find((item) => item.value === one(params.channel))?.value ?? "all";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [{ items: plans }, sold, { courts }] = await Promise.all([
    loadAdmin((api, token) => api.courtPackagePlans(token)),
    loadAdmin((api, token) =>
      api.soldCourtPackages(token, {
        status,
        page,
        ...(channel !== "all" && { channel }),
      }),
    ),
    loadBoardFormData(),
  ]);
  const pages = Math.max(1, Math.ceil(sold.total / sold.limit));
  const link = (nextStatus: string, nextPage = 1, nextChannel: string = channel) =>
    `${routes.adminCourtPackages}?status=${nextStatus}${nextChannel !== "all" ? `&channel=${nextChannel}` : ""}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Gói nhiều buổi</h1>
          <p className="text-sm text-muted-foreground">
            Tạo gói bán sẵn rồi bán cho khách; gói theo sân hoặc một số sân chơi, có hạn dùng tuỳ
            chọn.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SellPackageDialog plans={plans} />
          <PackagePlanDialog plan={null} courts={courts}>
            <AddPlanButton />
          </PackagePlanDialog>
        </div>
      </section>

      <ListCard label="Gói bán sẵn">
        <TableHead cols={PLAN_COLS} labels={["Gói", "Sân", "Số buổi", "Giá", "Thao tác"]} />
        {plans.length === 0 ? (
          <EmptyRows>Chưa có gói nào. Bấm Thêm gói để tạo.</EmptyRows>
        ) : (
          plans.map((plan) => (
            <TableRow key={plan.id} cols={PLAN_COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{plan.name}</span>
                <span className="mt-0.5 block">
                  <StatusPill tone={plan.isActive ? "good" : "neutral"}>
                    {plan.isActive ? "Đang bán" : "Đang tắt"}
                  </StatusPill>
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{plan.courtName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {plan.unitIds.length > 0 ? `${plan.unitIds.length} sân chơi` : "Mọi sân chơi"}
                  {plan.validityDays ? ` · ${plan.validityDays} ngày` : " · không hết hạn"}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {plan.sessionsCount} buổi
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(plan.price)}
              </span>
              <span className="flex flex-wrap items-center justify-end gap-2">
                <PackagePlanDialog plan={plan} courts={courts}>
                  <button
                    type="button"
                    aria-label={`Sửa ${plan.name}`}
                    className="flex size-8 items-center justify-center rounded-full border hover:bg-muted"
                  >
                    <EditIcon />
                  </button>
                </PackagePlanDialog>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      <ListCard
        label="Gói đã bán"
        toolbar={
          <>
            <FilterPill
              label="Gói đã bán"
              options={STATUSES.map((item) => ({
                label: item.label,
                href: link(item.value),
                active: item.value === status,
              }))}
            />
            <FilterPill
              label="Kênh bán"
              options={CHANNELS.map((item) => ({
                label: item.label,
                href: link(status, 1, item.value),
                active: item.value === channel,
              }))}
            />
          </>
        }
      >
        <TableHead
          cols={SOLD_COLS}
          labels={["Khách", "Gói", "Số buổi còn", "Hạn", "Trạng thái", ""]}
        />
        {sold.items.length === 0 ? (
          <EmptyRows>Chưa có gói nào khớp bộ lọc.</EmptyRows>
        ) : (
          sold.items.map((row) => (
            <TableRow key={row.id} cols={SOLD_COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.buyerName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.buyerPhone}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{row.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.courtName} · thu {formatMoney(row.pricePaid)}
                </span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {row.sessionsRemaining}/{row.sessionsTotal}
              </span>
              <span className="hidden truncate text-sm md:block">
                {row.expiresAt ? formatDateTime(row.expiresAt) : "Không hết hạn"}
              </span>
              <span>
                <StatusPill tone={row.valid ? "good" : "neutral"}>
                  {row.valid ? "Còn dùng" : row.sessionsRemaining === 0 ? "Hết buổi" : "Hết hạn"}
                </StatusPill>
              </span>
              <SoldPackageActions pack={row} />
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {sold.page}/{pages} · {sold.total} gói
          </span>
          <span className="flex gap-3">
            {sold.page > 1 && (
              <Link prefetch={false} href={link(status, sold.page - 1)} className="underline">
                Trang trước
              </Link>
            )}
            {sold.page < pages && (
              <Link prefetch={false} href={link(status, sold.page + 1)} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
