import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import { ProvinceDialog } from "@/features/admin/components/province-dialog";
import type { Paged, ProvinceRow } from "@/features/admin/insight-types";

export const metadata: Metadata = { title: "Tỉnh thành" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_7rem_8rem_minmax(0,1fr)_6rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Provinces({ searchParams }: Pick<PageProps<"/admin/provinces">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<Paged<ProvinceRow>>(token, "provinces", { page }),
  );

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Tỉnh thành</h1>
        <p className="text-sm text-muted-foreground">
          Danh mục tỉnh thành dùng để chọn địa chỉ sân. Sửa tên hiển thị, ảnh, toạ độ và mã vùng;
          danh sách phường xã lấy theo mã tỉnh.
        </p>
      </section>
      <ListCard label="Tỉnh thành">
        <TableHead cols={COLS} labels={["Tên", "Mã tỉnh", "Phường xã", "Toạ độ", ""]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có tỉnh thành nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden text-sm md:block">{item.code ?? ""}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.wardCount}</span>
              <span className="hidden text-sm md:block">
                {item.latitude !== null && item.longitude !== null
                  ? `${item.latitude}, ${item.longitude}`
                  : "Chưa có"}
              </span>
              <span className="flex justify-end">
                <ProvinceDialog
                  key={`${item.id}-${item.name}-${item.latitude}-${item.longitude}`}
                  province={item}
                />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminProvinces}?page=${next}`}
      />
    </>
  );
}

export default function ProvincesPage(props: PageProps<"/admin/provinces">) {
  return (
    <Suspense>
      <Provinces searchParams={props.searchParams} />
    </Suspense>
  );
}
