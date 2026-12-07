import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { NotificationRow, Paged } from "@/features/admin/insight-types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Thông báo đặt sân" };

const COLS = "md:grid-cols-[9rem_minmax(0,1.6fr)_minmax(0,1fr)_8rem_10rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Notifications({
  searchParams,
}: Pick<PageProps<"/admin/booking-notifications">, "searchParams">) {
  const params = await searchParams;
  const kind = (one(params.kind) ?? "").slice(0, 30);
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<NotificationRow> & { kinds: { kind: string; count: number }[] }>(
      token,
      "booking-notifications",
      { page, filter: kind || undefined },
    ),
  );
  const link = (next: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (next) query.set("kind", next);
    if (nextPage > 1) query.set("page", String(nextPage));
    const text = query.toString();
    return text ? `${routes.adminBookingNotifications}?${text}` : routes.adminBookingNotifications;
  };

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Thông báo đặt sân</h1>
          <p className="text-sm text-muted-foreground">
            Nhật ký thông báo hệ thống đã gửi vào ứng dụng của khách: nhắc nhận sân, nhắc sắp hết
            giờ và thông báo đơn.
          </p>
        </div>
        <nav aria-label="Lọc theo loại" className="flex flex-wrap gap-2">
          {[{ kind: "", count: 0 }, ...list.kinds].map((item) => (
            <Link
              key={item.kind}
              prefetch={false}
              href={link(item.kind)}
              aria-current={item.kind === kind ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm",
                item.kind === kind ? "bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              {item.kind === "" ? "Tất cả" : `${item.kind} (${item.count})`}
            </Link>
          ))}
        </nav>
      </section>
      <ListCard label="Thông báo đặt sân">
        <TableHead cols={COLS} labels={["Loại", "Nội dung", "Khách", "Đã đọc", "Gửi lúc"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có thông báo nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="text-sm">{item.kind}</span>
              <span className="min-w-0 text-sm">
                <span className="block truncate font-medium">{item.title}</span>
                <span className="block truncate text-muted-foreground">{item.body}</span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.customerName ?? item.phone}
              </span>
              <span className="hidden text-sm md:block">
                <StatusPill tone={item.readAt ? "good" : "neutral"}>
                  {item.readAt ? "Đã đọc" : "Chưa đọc"}
                </StatusPill>
              </span>
              <span className="hidden text-sm md:block">{formatDateTime(item.createdAt)}</span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => link(kind, next)}
      />
    </>
  );
}

export default function BookingNotificationsPage(props: PageProps<"/admin/booking-notifications">) {
  return (
    <Suspense>
      <Notifications searchParams={props.searchParams} />
    </Suspense>
  );
}
