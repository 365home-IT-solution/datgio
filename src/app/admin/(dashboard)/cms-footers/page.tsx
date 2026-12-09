import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsFooterDialog } from "@/features/admin/components/cms-company-dialogs";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import type { CmsFooterRow, CmsMenuRow, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Chân trang" };

const COLS = "md:grid-cols-[minmax(0,1.5fr)_6rem_7rem_11rem]";

async function Footers() {
  const [footers, companies, menus] = await loadAdmin((api, token) =>
    Promise.all([
      api.cmsGet<{ items: CmsFooterRow[] }>(token, "cms-footers"),
      api.cmsGet<{ id: number; name: string }[]>(token, "cms-companies/options"),
      api.cmsList<CmsPaged<CmsMenuRow>>(token, "cms-menus", {}),
    ]),
  );
  const menuOptions = menus.items.map((menu) => ({ id: menu.id, name: menu.name }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Chân trang</h1>
          <p className="text-sm text-muted-foreground">
            Chân trang website gồm nhiều cột: văn bản, ảnh, bản đồ, thông tin công ty, menu và mạng
            xã hội. Chưa bật chân trang nào thì website dùng chân trang mặc định.
          </p>
        </div>
        <CmsFooterDialog footer={null} businesses={companies} menus={menuOptions} />
      </section>

      <ListCard label="Chân trang">
        <TableHead cols={COLS} labels={["Tên", "Số cột", "Trạng thái", "Thao tác"]} />
        {footers.items.length === 0 ? (
          <EmptyRows>Chưa có chân trang nào.</EmptyRows>
        ) : (
          footers.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.columnCount}</span>
              <span className="hidden text-sm md:block">
                <StatusPill tone={item.isActive ? "good" : "neutral"}>
                  {item.isActive ? "Đang bật" : "Tắt"}
                </StatusPill>
              </span>
              <span className="flex items-center justify-end gap-2">
                <CmsFooterDialog
                  key={`${item.id}-${item.name}-${item.columnCount}-${item.isActive}`}
                  footer={item}
                  businesses={companies}
                  menus={menuOptions}
                />
                <CmsDeleteButton resource="cms-footers" id={item.id} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}

export default function CmsFootersPage() {
  return (
    <Suspense>
      <Footers />
    </Suspense>
  );
}
