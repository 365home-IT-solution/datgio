import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsMenuDialog } from "@/features/admin/components/cms-menu-dialog";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import type { CmsMenuRow, CmsPageOption, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Menu" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_6rem_7rem_11rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Menus({ searchParams }: Pick<PageProps<"/admin/cms-menus">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const [list, pages] = await loadAdmin((api, token) =>
    Promise.all([
      api.cmsList<CmsPaged<CmsMenuRow>>(token, "cms-menus", { page }),
      api.cmsGet<CmsPageOption[]>(token, "cms-pages/options"),
    ]),
  );

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Menu</h1>
          <p className="text-sm text-muted-foreground">
            Menu điều hướng của website và app: gắn vào vị trí (header, footer...) và sắp xếp các
            mục tối đa 3 tầng.
          </p>
        </div>
        <CmsMenuDialog menu={null} pages={pages} />
      </section>

      <ListCard label="Menu">
        <TableHead cols={COLS} labels={["Tên menu", "Vị trí", "Số mục", "Hiển thị", "Thao tác"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có menu nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.locations.length > 0 ? item.locations.join(", ") : "Chưa gắn vị trí"}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{item.itemCount}</span>
              <span className="hidden text-sm md:block">
                <StatusPill tone={item.isVisible ? "good" : "neutral"}>
                  {item.isVisible ? "Hiện" : "Ẩn"}
                </StatusPill>
              </span>
              <span className="flex items-center justify-end gap-2">
                <CmsMenuDialog
                  key={`${item.id}-${item.name}-${item.itemCount}-${item.locations.join()}`}
                  menu={item}
                  pages={pages}
                />
                <CmsDeleteButton resource="cms-menus" id={item.id} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminCmsMenus}?page=${next}`}
      />
    </>
  );
}

export default function CmsMenusPage(props: PageProps<"/admin/cms-menus">) {
  return (
    <Suspense>
      <Menus searchParams={props.searchParams} />
    </Suspense>
  );
}
