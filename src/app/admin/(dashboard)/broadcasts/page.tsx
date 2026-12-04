import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { BroadcastCancel } from "@/features/broadcast/components/broadcast-cancel";
import { BroadcastForm } from "@/features/broadcast/components/broadcast-form";
import { loadAdminBroadcast } from "@/features/broadcast/load";
import { BROADCAST_STATUS, type BroadcastStatus } from "@/types/broadcast";

export const metadata: Metadata = { title: "Thông báo hàng loạt" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_9rem_minmax(0,1fr)_10rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const TONE = { scheduled: "warn", sent: "good", cancelled: "neutral" } as const;

/** Thông báo gửi hàng loạt đến khách, vào hộp thư trong ứng dụng (như Push Notification của 365sport) */
export default async function BroadcastsPage({ searchParams }: PageProps<"/admin/broadcasts">) {
  const params = await searchParams;
  const raw = one(params.status);
  const status: BroadcastStatus | undefined =
    raw === "scheduled" || raw === "sent" || raw === "cancelled" ? raw : undefined;
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminBroadcast((api, token) => api.list(token, { status, page }));
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: { status?: string; page?: number }) => {
    const next = new URLSearchParams();
    const nextStatus = "status" in target ? target.status : status;
    if (nextStatus) next.set("status", nextStatus);
    if (target.page && target.page > 1) next.set("page", String(target.page));
    const text = next.toString();
    return text ? `${routes.adminBroadcasts}?${text}` : routes.adminBroadcasts;
  };

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Thông báo hàng loạt</h1>
        <p className="text-sm text-muted-foreground">
          Gửi thông báo đến hộp thư của khách trong ứng dụng, ngay lập tức hoặc hẹn giờ. Kênh đẩy
          Firebase sẽ gắn vào khi có khoá.
        </p>
      </section>

      <BroadcastForm />

      <ListCard
        label="Thông báo đã soạn"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link({ status: undefined }), active: !status },
              ...Object.entries(BROADCAST_STATUS).map(([value, label]) => ({
                label,
                href: link({ status: value }),
                active: status === value,
              })),
            ]}
          />
        }
      >
        <TableHead cols={COLS} labels={["Thông báo", "Gửi đến", "Kết quả", "Thời điểm", ""]} />
        {result.items.length === 0 ? (
          <EmptyRows>Chưa có thông báo nào.</EmptyRows>
        ) : (
          result.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.body}</span>
              </span>
              <span className="hidden text-sm md:block">
                {item.audience === "all" ? "Tất cả khách" : `${item.phones.length} số`}
              </span>
              <span className="hidden min-w-0 text-sm md:block">
                <StatusPill tone={TONE[item.status]}>{BROADCAST_STATUS[item.status]}</StatusPill>
                {item.status === "sent" && (
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {item.sentCount} khách
                    {item.missingCount > 0 ? `, ${item.missingCount} số không có tài khoản` : ""}
                  </span>
                )}
              </span>
              <span className="hidden text-sm md:block">
                {formatDateTime(item.sentAt ?? item.scheduledAt ?? item.createdAt)}
              </span>
              <span className="flex justify-end">
                {item.status === "scheduled" ? (
                  <BroadcastCancel id={item.id} title={item.title} />
                ) : (
                  <StatusPill tone={TONE[item.status]}>{BROADCAST_STATUS[item.status]}</StatusPill>
                )}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link({ page: result.page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link({ page: result.page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
