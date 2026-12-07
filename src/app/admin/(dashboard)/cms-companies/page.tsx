import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsBusinessDialog } from "@/features/admin/components/cms-company-dialogs";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import { EmptyRows, ListCard, TableHead, TableRow } from "@/features/admin/components/list-ui";
import type { CmsBusiness, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Thông tin công ty" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_11rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Companies({
  searchParams,
}: Pick<PageProps<"/admin/cms-companies">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<CmsPaged<CmsBusiness>>(token, "cms-companies", { page }),
  );

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Thông tin công ty</h1>
          <p className="text-sm text-muted-foreground">
            Tên, địa chỉ, liên hệ và mã số thuế. Chọn công ty vào cột của chân trang để hiển thị
            trên website.
          </p>
        </div>
        <CmsBusinessDialog business={null} />
      </section>

      <ListCard label="Công ty">
        <TableHead
          cols={COLS}
          labels={["Công ty", "Địa chỉ", "Liên hệ", "Mã số thuế", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có công ty nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">{item.address}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">
                {item.phone} · {item.email}
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">{item.taxCode ?? ""}</span>
              <span className="flex items-center justify-end gap-2">
                <CmsBusinessDialog key={`${item.id}-${item.name}-${item.phone}`} business={item} />
                <CmsDeleteButton resource="cms-companies" id={item.id} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminCmsCompanies}?page=${next}`}
      />
    </>
  );
}

export default function CmsCompaniesPage(props: PageProps<"/admin/cms-companies">) {
  return (
    <Suspense>
      <Companies searchParams={props.searchParams} />
    </Suspense>
  );
}
