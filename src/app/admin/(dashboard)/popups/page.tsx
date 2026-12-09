import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { PopupDialog } from "@/features/admin/components/popup-dialog";

export const metadata: Metadata = { title: "Popup chào" };

const COLS = "md:grid-cols-[7rem_minmax(0,1fr)_5rem_6rem]";

/** Ảnh popup chào khi khách mở app hoặc website (như ManagePopups của 365sport) */
export default async function PopupsPage() {
  const { items } = await loadAdmin((api, token) => api.popups(token));
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Popup chào</h1>
          <p className="text-sm text-muted-foreground">
            Ảnh hiện lần lượt khi khách mở app hoặc website, theo thứ tự. Tổng: {items.length}.
          </p>
        </div>
        <PopupDialog popup={null} />
      </section>
      <ListCard label="Popup chào">
        <TableHead cols={COLS} labels={["Ảnh", "Đường dẫn", "Thứ tự", ""]} />
        {items.length === 0 ? (
          <EmptyRows>Chưa có ảnh popup nào.</EmptyRows>
        ) : (
          items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span>
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh nhỏ trong bảng quản trị
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="h-16 w-12 rounded-lg border object-cover"
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">Không có ảnh</span>
                )}
              </span>
              <span className="min-w-0 truncate text-sm text-muted-foreground">
                {item.url ?? "—"}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{item.sortOrder}</span>
              <span className="md:flex md:justify-end">
                <PopupDialog key={`${item.id}-${item.sortOrder}-${item.imageId}`} popup={item} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
