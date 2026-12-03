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
import { ReferralSettingsForm } from "@/features/admin/components/referral-settings-form";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Giới thiệu bạn bè" };

const COLS = "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_7rem_9rem]";
const FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "joined", label: "Chờ đơn đầu" },
  { value: "rewarded", label: "Đã thưởng" },
] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Giới thiệu bạn bè (như tab "Giới thiệu bạn bè" của Cài đặt chung ở 365sport): cấu hình thưởng và người được giới thiệu */
export default async function ReferralsPage({ searchParams }: PageProps<"/admin/referrals">) {
  const params = await searchParams;
  const asked = one(params.filter);
  const filter = FILTERS.find((item) => item.value === asked)?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [settings, data] = await Promise.all([
    loadAdmin((api, token) => api.referralSettings(token)),
    loadAdmin((api, token) => api.referrals(token, { status: filter || undefined, page })),
  ]);
  const link = (nextFilter: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (nextFilter) query.set("filter", nextFilter);
    if (nextPage > 1) query.set("page", String(nextPage));
    const text = query.toString();
    return text ? `${routes.adminReferrals}?${text}` : routes.adminReferrals;
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Giới thiệu bạn bè</h1>
        <p className="mb-5 text-sm text-muted-foreground">
          Mỗi khách có một mã giới thiệu. Bạn đăng ký kèm mã được thưởng ngay; người giới thiệu chỉ
          được thưởng sau khi bạn thanh toán xong đơn đầu tiên (chặn tạo tài khoản ảo lấy thưởng).{" "}
          {data.summary.all} người được giới thiệu, {data.summary.rewarded} người đã thưởng.
        </p>
        <ReferralSettingsForm settings={settings} />
      </section>

      <ListCard
        label="Người được giới thiệu"
        toolbar={
          <FilterPill
            label="Lọc"
            options={FILTERS.map((item) => ({
              label: item.label,
              href: link(item.value),
              active: item.value === filter,
            }))}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Người giới thiệu", "Người được giới thiệu", "Mã", "Trạng thái", "Ngày"]}
        />
        {data.items.length === 0 ? (
          <EmptyRows>Chưa có người được giới thiệu nào.</EmptyRows>
        ) : (
          data.items.map((row) => (
            <TableRow key={row.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {row.referrerName ?? "Khách"}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.referrerPhone}
                </span>
              </span>
              <span className="hidden min-w-0 md:block">
                <span className="block truncate text-sm font-medium">
                  {row.refereeName ?? "Khách"}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {row.refereePhone}
                </span>
              </span>
              <span className="hidden text-sm md:block">{row.code}</span>
              <span>
                {row.status === "rewarded" ? (
                  <StatusPill tone="good">Đã thưởng</StatusPill>
                ) : (
                  <StatusPill tone="warn">Chờ đơn đầu</StatusPill>
                )}
              </span>
              <span className="hidden text-xs text-muted-foreground md:block">
                {formatDateTime(row.rewardedAt ?? row.createdAt)}
              </span>
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {data.page}/{pages} · {data.total} người
          </span>
          <span className="flex gap-3">
            {data.page > 1 && (
              <Link prefetch={false} href={link(filter, data.page - 1)} className="underline">
                Trang trước
              </Link>
            )}
            {data.page < pages && (
              <Link prefetch={false} href={link(filter, data.page + 1)} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
