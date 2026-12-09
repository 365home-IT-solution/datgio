import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsPageDialog } from "@/features/admin/components/cms-simple-dialogs";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import type { CmsPage, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Trang tĩnh" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_6rem_8rem_10rem_11rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Pages({ searchParams }: Pick<PageProps<"/admin/cms-pages">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<CmsPaged<CmsPage>>(token, "cms-pages", { page }),
  );

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Trang tĩnh</h1>
          <p className="text-sm text-muted-foreground">
            Danh sách trang để gắn vào mục menu. Trang đang có khối nội dung hoặc đang nằm trong
            menu thì kiểm tra kỹ trước khi xoá.
          </p>
        </div>
        <CmsPageDialog page={null} />
      </section>

      <ListCard label="Trang tĩnh">
        <TableHead
          cols={COLS}
          labels={["Tiêu đề", "Số khối", "Trong menu", "Cập nhật", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có trang nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.title}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.blockCount}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.menuCount} mục</span>
              <span className="hidden text-sm md:block">{formatDateTime(item.updatedAt)}</span>
              <span className="flex items-center justify-end gap-2">
                <CmsPageDialog key={`${item.id}-${item.title}`} page={item} />
                <CmsDeleteButton resource="cms-pages" id={item.id} label={item.title} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminCmsPages}?page=${next}`}
      />
    </>
  );
}

export default function CmsPagesPage(props: PageProps<"/admin/cms-pages">) {
  return (
    <Suspense>
      <Pages searchParams={props.searchParams} />
    </Suspense>
  );
}
