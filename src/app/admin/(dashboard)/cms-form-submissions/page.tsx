import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CmsPager } from "@/features/admin/components/cms-pager";
import { CmsSubmissionCard } from "@/features/admin/components/cms-submission-row";
import { FilterPill } from "@/features/admin/components/filter-pill";
import { EmptyRows, ListCard } from "@/features/admin/components/list-ui";
import type { CmsFormRow, CmsPaged, CmsSubmissionList } from "@/types/admin";

export const metadata: Metadata = { title: "Lượt gửi biểu mẫu" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const VIEWED = [
  { value: "", label: "Tất cả" },
  { value: "0", label: "Chưa xem" },
  { value: "1", label: "Đã xem" },
] as const;

async function Submissions({
  searchParams,
}: Pick<PageProps<"/admin/cms-form-submissions">, "searchParams">) {
  const params = await searchParams;
  const page = Math.max(1, Number(one(params.page)) || 1);
  const formId = Number(one(params.formId)) || undefined;
  const viewed = VIEWED.find((item) => item.value === one(params.viewed))?.value ?? "";
  const [list, forms] = await loadAdmin((api, token) =>
    Promise.all([
      api.cmsList<CmsSubmissionList>(token, "cms-form-submissions", {
        page,
        formId,
        viewed: viewed || undefined,
      }),
      api.cmsList<CmsPaged<CmsFormRow>>(token, "cms-forms", { page: 1 }),
    ]),
  );
  const link = (next: { formId?: number; viewed?: string; page?: number }) => {
    const query = new URLSearchParams();
    const f = "formId" in next ? next.formId : formId;
    const v = "viewed" in next ? next.viewed : viewed;
    if (f) query.set("formId", String(f));
    if (v) query.set("viewed", v);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `${routes.adminCmsSubmissions}?${text}` : routes.adminCmsSubmissions;
  };

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Lượt gửi biểu mẫu</h1>
        <p className="text-sm text-muted-foreground">
          Thông tin khách gửi qua các biểu mẫu. Hiện có {list.unread} lượt chưa xem.
        </p>
      </section>

      <ListCard
        label="Lượt gửi biểu mẫu"
        toolbar={
          <>
            <FilterPill
              label="Biểu mẫu"
              options={[
                { label: "Tất cả", href: link({ formId: undefined }), active: !formId },
                ...forms.items.map((form) => ({
                  label: form.name,
                  href: link({ formId: form.id }),
                  active: form.id === formId,
                })),
              ]}
            />
            <FilterPill
              label="Tình trạng"
              options={VIEWED.map((item) => ({
                label: item.label,
                href: link({ viewed: item.value }),
                active: item.value === viewed,
              }))}
            />
          </>
        }
      >
        {list.items.length === 0 ? (
          <EmptyRows>Chưa có lượt gửi nào khớp bộ lọc.</EmptyRows>
        ) : (
          <div className="flex flex-col gap-3 p-1">
            {list.items.map((item) => (
              <CmsSubmissionCard key={`${item.id}-${item.isViewed}`} item={item} />
            ))}
          </div>
        )}
      </ListCard>
      <CmsPager
        page={page}
        total={list.total}
        limit={list.limit}
        href={(next) => link({ page: next })}
      />
    </>
  );
}

export default function CmsSubmissionsPage(props: PageProps<"/admin/cms-form-submissions">) {
  return (
    <Suspense>
      <Submissions searchParams={props.searchParams} />
    </Suspense>
  );
}
