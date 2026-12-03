import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PaymentConfirmButton } from "@/features/admin/components/partner-signup-actions";
import { PlanDialog } from "@/features/admin/components/plan-dialog";
import { formatDateTime, formatMoney } from "@/features/admin/format";

export const metadata: Metadata = { title: "Gói dịch vụ" };

const PLAN_COLS = "md:grid-cols-[minmax(0,1.2fr)_9rem_minmax(0,1.4fr)_6rem_6rem]";
const PAY_COLS = "md:grid-cols-[7rem_minmax(0,1.2fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_9rem]";
const FILTERS = [
  { value: "pending", label: "Chờ thanh toán" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "all", label: "Tất cả" },
] as const;
const LABEL = { pending: "Chờ", paid: "Đã trả", cancelled: "Đã huỷ", expired: "Hết hạn" } as const;
const TONE = { pending: "warn", paid: "good", cancelled: "neutral", expired: "neutral" } as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Gói dịch vụ thuê bao của đối tác (như PartnerPlanResource và giao dịch phí gói của 365sport): cấu hình giá, kỳ và ưu đãi;
 * theo dõi giao dịch chuyển khoản (mã SB, tiền về đúng số thì tự gia hạn) và xác nhận tay khi cần.
 */
export default async function SubscriptionPlansPage({
  searchParams,
}: PageProps<"/admin/subscription-plans">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.status))?.value ?? "pending";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [plans, payments] = await loadAdmin((api, token) =>
    Promise.all([
      api.subscriptionPlans(token),
      api.subscriptionPayments(token, { page, ...(filter !== "all" && { status: filter }) }),
    ]),
  );
  const pages = Math.max(1, Math.ceil(payments.total / payments.limit));
  const link = (status: string, nextPage = 1) =>
    `${routes.adminSubscriptionPlans}?status=${status}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Gói dịch vụ</h1>
          <p className="text-sm text-muted-foreground">
            Đối tác trả phí theo kỳ 1, 3, 6, 9 hoặc 12 lần. Hết hạn mà chưa gia hạn thì tài khoản bị
            khoá cho tới khi thanh toán.
          </p>
        </div>
        <PlanDialog plan={null} />
      </section>

      <ListCard label="Gói dịch vụ">
        <TableHead
          cols={PLAN_COLS}
          labels={["Gói", "Giá một kỳ", "Ưu đãi nhiều kỳ", "Dùng thử", ""]}
        />
        {plans.length === 0 ? (
          <EmptyRows>Chưa có gói nào. Thêm gói để duyệt đăng ký đối tác.</EmptyRows>
        ) : (
          plans.map((plan) => (
            <TableRow
              key={`${plan.id}-${plan.name}-${plan.priceVnd}-${plan.isActive}-${plan.isDefault}`}
              cols={PLAN_COLS}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">{plan.name}</span>
                {plan.isDefault && <StatusPill tone="good">Mặc định</StatusPill>}
                {!plan.isActive && <StatusPill tone="neutral">Tắt</StatusPill>}
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {plan.priceVnd > 0 ? formatMoney(plan.priceVnd) : "Chưa có phí"} /{" "}
                {plan.periodMonths} tháng
              </span>
              <span className="hidden truncate text-sm md:block">
                {plan.periods
                  .filter((item) => item.discountPercent > 0)
                  .map((item) => `${item.periods} kỳ −${item.discountPercent}%`)
                  .join(", ") || "Không"}
              </span>
              <span className="hidden text-sm md:block">
                {plan.trialMonths > 0 ? `${plan.trialMonths} tháng` : "Mặc định"}
              </span>
              <span className="flex justify-end">
                <PlanDialog
                  key={`${plan.id}-${plan.name}-${plan.priceVnd}-${plan.isActive}-${plan.isDefault}-${plan.trialMonths}`}
                  plan={plan}
                />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      <ListCard
        label="Giao dịch phí gói"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead
          cols={PAY_COLS}
          labels={["Mã", "Đối tác", "Gói", "Số tiền", "Trạng thái", "Thao tác"]}
        />
        {payments.items.length === 0 ? (
          <EmptyRows>Chưa có giao dịch nào khớp bộ lọc.</EmptyRows>
        ) : (
          payments.items.map((item) => (
            <TableRow key={item.id} cols={PAY_COLS}>
              <span className="text-sm font-medium tabular-nums">{item.code}</span>
              <span className="min-w-0 truncate text-sm">{item.partnerName}</span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{item.planName}</span>
                <span className="block text-xs text-muted-foreground">{item.months} tháng</span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">
                {item.amount > 0 ? formatMoney(item.amount) : "Chờ báo giá"}
              </span>
              <span className="hidden min-w-0 md:block">
                <StatusPill tone={TONE[item.status]}>{LABEL[item.status]}</StatusPill>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.status === "paid" && item.extendsTo
                    ? `đến ${formatDateTime(item.extendsTo)}`
                    : (item.note ?? formatDateTime(item.createdAt))}
                </span>
              </span>
              <span className="col-span-2 md:col-span-1 md:flex md:justify-end">
                <PaymentConfirmButton payment={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Link prefetch={false} href={link(filter, page - 1)} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link prefetch={false} href={link(filter, page + 1)} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
