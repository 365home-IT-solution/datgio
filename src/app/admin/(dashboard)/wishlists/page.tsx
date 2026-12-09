import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { Paged, WishlistRow } from "@/features/admin/insight-types";

export const metadata: Metadata = { title: "Sân yêu thích" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_10rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Wishlists({ searchParams }: Pick<PageProps<"/admin/wishlists">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<WishlistRow> & { top: { courtName: string; count: number }[] }>(
      token,
      "wishlists",
      { page },
    ),
  );

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Sân yêu thích</h1>
          <p className="text-sm text-muted-foreground">
            Sân khách đã thả tim trên website và app, để biết sân nào được quan tâm.
          </p>
        </div>
        {list.top.length > 0 && (
          <ul className="flex flex-wrap gap-2 text-sm">
            {list.top.map((item) => (
              <li key={item.courtName} className="rounded-full border px-4 py-1.5">
                {item.courtName} <strong>{item.count}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ListCard label="Sân yêu thích">
        <TableHead cols={COLS} labels={["Khách", "Sân", "Ngày thích"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có sân nào được yêu thích.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 text-sm">
                <span className="block truncate font-medium">{item.customerName ?? "Khách"}</span>
                <span className="text-muted-foreground">{item.phone}</span>
              </span>
              <span className="min-w-0 truncate text-sm">{item.courtName}</span>
              <span className="hidden text-sm md:block">{formatDateTime(item.createdAt)}</span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminWishlists}?page=${next}`}
      />
    </>
  );
}

export default function WishlistsPage(props: PageProps<"/admin/wishlists">) {
  return (
    <Suspense>
      <Wishlists searchParams={props.searchParams} />
    </Suspense>
  );
}
