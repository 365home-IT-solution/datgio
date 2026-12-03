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
import { SignupActions } from "@/features/admin/components/partner-signup-actions";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Đăng ký đối tác" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_8rem_minmax(0,1fr)_minmax(0,1.2fr)]";
const FILTERS = [
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Từ chối" },
  { value: "all", label: "Tất cả" },
] as const;
const TONE = { pending: "warn", approved: "good", rejected: "neutral" } as const;
const LABEL = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Từ chối" } as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Đối tác tự đăng ký (như PartnerOnboardingService của 365sport): admin duyệt thì tạo tài khoản chủ đăng nhập bằng số
 * điện thoại cùng mật khẩu tạm và tặng gói dùng thử; từ chối thì ghi lý do.
 */
export default async function PartnerSignupsPage({
  searchParams,
}: PageProps<"/admin/partner-signups">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.status))?.value ?? "pending";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [list, plans] = await loadAdmin((api, token) =>
    Promise.all([
      api.partnerSignups(token, { page, ...(filter !== "all" && { status: filter }) }),
      api.subscriptionPlans(token),
    ]),
  );
  const pages = Math.max(1, Math.ceil(list.total / list.limit));
  const link = (status: string, nextPage = 1) =>
    `${routes.adminPartnerSignups}?status=${status}${nextPage > 1 ? `&page=${nextPage}` : ""}`;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Đăng ký đối tác</h1>
          <p className="text-sm text-muted-foreground">
            Đối tác tự đăng ký ở trang công khai. Đang chờ duyệt: {list.pending}.
          </p>
        </div>
      </section>

      <ListCard
        label="Đăng ký đối tác"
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
        <TableHead cols={COLS} labels={["Cơ sở", "Người đại diện", "Gửi lúc", "Gói", "Thao tác"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có đăng ký nào khớp bộ lọc.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.partnerType === "court" ? "Sân thể thao" : "Chỗ ở"}
                  {item.address ? ` · ${item.address}` : ""}
                </span>
                {item.status === "rejected" && item.note && (
                  <span className="block truncate text-xs text-muted-foreground">
                    Lý do: {item.note}
                  </span>
                )}
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm">{item.representativeName}</span>
                <span className="block truncate text-xs text-muted-foreground tabular-nums">
                  {item.phone}
                </span>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(item.submittedAt)}</span>
              <span className="hidden min-w-0 text-sm md:block">
                <StatusPill tone={TONE[item.status]}>{LABEL[item.status]}</StatusPill>
                {item.planName && (
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {item.planName}
                    {item.expiresAt ? ` đến ${formatDateTime(item.expiresAt)}` : ""}
                  </span>
                )}
              </span>
              <span className="col-span-2 md:col-span-1 md:flex md:justify-end">
                <SignupActions signup={item} plans={plans.filter((plan) => plan.isActive)} />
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
