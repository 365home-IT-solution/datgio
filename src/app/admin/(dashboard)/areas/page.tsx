import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin, requirePlatformAdmin } from "@/features/admin/admin-api";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";

export const metadata: Metadata = { title: "Khu vực" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_6rem]";

/**
 * Khu vực (SEO local): tỉnh/thành và phường/xã có sân đang hiển thị. Danh sách sinh từ địa chỉ của sân nên muốn thêm
 * hay đổi khu vực thì sửa địa chỉ ở trang sân. Mỗi khu vực là một trang `/khu-vuc/<slug>/` trên website.
 */
export default async function AreasPage() {
  await requirePlatformAdmin();
  const areas = await loadAdmin((api) => api.areas());
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Khu vực</h1>
        <p className="text-sm text-muted-foreground">
          Tỉnh thành, phường xã có sân đang hiển thị. Tự sinh từ địa chỉ của sân, mỗi khu vực là một
          trang SEO local trên website.
        </p>
      </section>

      <ListCard label="Khu vực">
        <TableHead cols={COLS} labels={["Khu vực", "Loại", "Trang công khai", "Số sân"]} />
        {areas.length === 0 ? (
          <EmptyRows>Chưa có sân nào có địa chỉ khu vực.</EmptyRows>
        ) : (
          areas.map((area) => (
            <TableRow key={`${area.kind}-${area.slug}`} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">
                {area.name}
                {area.provinceName && (
                  <span className="font-normal text-muted-foreground"> · {area.provinceName}</span>
                )}
              </span>
              <span className="hidden text-sm text-muted-foreground md:block">
                {area.kind === "province" ? "Tỉnh, thành phố" : "Phường, xã"}
              </span>
              <span className="hidden min-w-0 truncate font-mono text-xs md:block">
                <Link
                  href={routes.area(area.slug)}
                  target="_blank"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  {routes.area(area.slug)}
                  <ExternalLink aria-hidden className="size-3" />
                </Link>
              </span>
              <span className="text-right text-sm tabular-nums">{area.courtCount}</span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
