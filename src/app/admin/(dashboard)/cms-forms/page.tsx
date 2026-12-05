import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsFormDialog } from "@/features/admin/components/cms-form-dialog";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import type { CmsFormRow, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Biểu mẫu" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_6rem_8rem_8rem_11rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Forms({ searchParams }: Pick<PageProps<"/admin/cms-forms">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<CmsPaged<CmsFormRow>>(token, "cms-forms", { page }),
  );

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Biểu mẫu</h1>
          <p className="text-sm text-muted-foreground">
            Biểu mẫu liên hệ, đăng ký cho website và app. Khách gửi xong, thông tin nằm ở mục Lượt
            gửi biểu mẫu.
          </p>
        </div>
        <CmsFormDialog form={null} />
      </section>

      <ListCard label="Biểu mẫu">
        <TableHead
          cols={COLS}
          labels={["Tên biểu mẫu", "Số trường", "Lượt gửi", "Chưa xem", "Thao tác"]}
        />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có biểu mẫu nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">
                {item.name}{" "}
                <span className="text-xs font-normal text-muted-foreground">#{item.id}</span>
              </span>
              <span className="hidden text-sm tabular-nums md:block">{item.fieldCount}</span>
              <span className="hidden text-sm md:block">
                <Link
                  prefetch={false}
                  href={`${routes.adminCmsSubmissions}?formId=${item.id}`}
                  className="tabular-nums underline"
                >
                  {item.submissionCount}
                </Link>
              </span>
              <span className="hidden text-sm md:block">
                {item.unreadCount > 0 ? (
                  <StatusPill tone="warn">{item.unreadCount} mới</StatusPill>
                ) : (
                  "—"
                )}
              </span>
              <span className="flex items-center justify-end gap-2">
                <CmsFormDialog key={`${item.id}-${item.name}-${item.fieldCount}`} form={item} />
                <CmsDeleteButton resource="cms-forms" id={item.id} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminCmsForms}?page=${next}`}
      />
    </>
  );
}

export default function CmsFormsPage(props: PageProps<"/admin/cms-forms">) {
  return (
    <Suspense>
      <Forms searchParams={props.searchParams} />
    </Suspense>
  );
}
