import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsFaqDialog } from "@/features/admin/components/cms-simple-dialogs";
import { CmsDeleteButton } from "@/features/admin/components/cms-ui";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import type { CmsFaq, CmsPaged } from "@/types/admin";

export const metadata: Metadata = { title: "Hỏi đáp" };

const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6rem_7rem_11rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Faqs({ searchParams }: Pick<PageProps<"/admin/cms-faqs">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const list = await loadAdmin((api, token) =>
    api.cmsList<CmsPaged<CmsFaq>>(token, "cms-faqs", { page }),
  );

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Hỏi đáp</h1>
          <p className="text-sm text-muted-foreground">
            Các bộ câu hỏi thường gặp. Bộ Xuất bản có địa chỉ /public/faqs/&lt;đường dẫn&gt; cho
            website và app.
          </p>
        </div>
        <CmsFaqDialog faq={null} />
      </section>

      <ListCard label="Hỏi đáp">
        <TableHead cols={COLS} labels={["Tên", "Đường dẫn", "Số câu", "Trạng thái", "Thao tác"]} />
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có bộ hỏi đáp nào.</EmptyRows>
        ) : (
          list.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">{item.slug}</span>
              <span className="hidden text-sm tabular-nums md:block">{item.itemCount}</span>
              <span className="hidden text-sm md:block">
                <StatusPill tone={item.status === "published" ? "good" : "neutral"}>
                  {item.status === "published" ? "Xuất bản" : "Nháp"}
                </StatusPill>
              </span>
              <span className="flex items-center justify-end gap-2">
                <CmsFaqDialog key={`${item.id}-${item.updatedAt}`} faq={item} />
                <CmsDeleteButton resource="cms-faqs" id={item.id} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => `${routes.adminCmsFaqs}?page=${next}`}
      />
    </>
  );
}

export default function CmsFaqsPage(props: PageProps<"/admin/cms-faqs">) {
  return (
    <Suspense>
      <Faqs searchParams={props.searchParams} />
    </Suspense>
  );
}
