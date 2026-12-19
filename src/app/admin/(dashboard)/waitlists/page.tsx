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
import type { Paged, WaitlistRow } from "@/features/admin/insight-types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Danh sách chờ giờ" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_9rem_minmax(0,1fr)_8rem]";
const FILTERS = [
  { value: "", label: "Tất cả" },
  { value: "waiting", label: "Đang chờ" },
  { value: "notified", label: "Đã báo" },
] as const;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Waitlists({ searchParams }: Pick<PageProps<"/admin/waitlists">, "searchParams">) {
  const params = await searchParams;
  const filter = FILTERS.find((item) => item.value === one(params.filter))?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<WaitlistRow>>(token, "waitlists", { page, filter: filter || undefined }),
  );
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
  const link = (next: string, nextPage = 1) => {
    const query = new URLSearchParams();
    if (next) query.set("filter", next);
    if (nextPage > 1) query.set("page", String(nextPage));
    const text = query.toString();
    return text ? `${routes.adminWaitlists}?${text}` : routes.adminWaitlists;
  };

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Danh sách chờ giờ</h1>
          <p className="text-sm text-muted-foreground">
            Khách đăng ký chờ khung giờ đang kín. Khi có người huỷ, hệ thống báo cho khách đăng ký
            sớm nhất.
          </p>
        </div>
        <nav aria-label="Lọc" className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <Link
              key={item.value}
              prefetch={false}
              href={link(item.value)}
              aria-current={item.value === filter ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm",
                item.value === filter ? "bg-foreground text-background" : "hover:bg-muted",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </section>
      <ListCard label="Danh sách chờ giờ">
        <TableHead cols={COLS} labels={["Khách", "Sân", "Ngày", "Khung giờ", "Trạng thái"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có khách nào chờ giờ.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 text-sm">
                <span className="block truncate font-medium">{item.customerName ?? "Khách"}</span>
                <span className="text-muted-foreground">{item.phone}</span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.courtName} · {item.unitName}
              </span>
              <span className="hidden text-sm md:block">
                {item.date.slice(8, 10)}/{item.date.slice(5, 7)}/{item.date.slice(0, 4)}
              </span>
              <span className="hidden text-sm md:block">{item.time}</span>
              <span className="text-sm">
                <StatusPill
                  tone={item.notifiedAt ? "good" : item.date < today ? "neutral" : "warn"}
                >
                  {item.notifiedAt
                    ? `Đã báo ${formatDateTime(item.notifiedAt)}`
                    : item.date < today
                      ? "Đã qua ngày"
                      : "Đang chờ"}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => link(filter, next)}
      />
    </>
  );
}

export default function WaitlistsPage(props: PageProps<"/admin/waitlists">) {
  return (
    <Suspense>
      <Waitlists searchParams={props.searchParams} />
    </Suspense>
  );
}
