import type { Metadata } from "next";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  HrCatalogDialog,
  HrDeleteButton,
  HrTemplateDialog,
  KIND_LABEL,
} from "@/features/admin/components/hr-catalog-dialog";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { loadHrOptions, one } from "@/features/admin/hr-data";
import type { HrCatalogKind } from "@/types/admin";

export const metadata: Metadata = { title: "Danh mục lương" };

const KINDS = [...Object.keys(KIND_LABEL), "templates"] as (HrCatalogKind | "templates")[];
const COLS = "md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_6rem_9rem]";

const describe = (item: {
  calcType: string | null;
  defaultAmount: number | null;
  roomCleaningRate: number | null;
  consultationRate: number | null;
}) => {
  if (item.calcType === "piece_rate") {
    return `Theo lượt: dọn ${formatMoney(item.roomCleaningRate ?? 0)}, tư vấn ${formatMoney(item.consultationRate ?? 0)}`;
  }
  if (item.calcType === "percentage") return `${item.defaultAmount ?? 0}% lương cơ bản`;
  if (item.defaultAmount !== null) return formatMoney(item.defaultAmount);
  return item.calcType === "fixed" ? "Cố định" : "—";
};

async function Catalog({ searchParams }: Pick<PageProps<"/admin/hr/catalog">, "searchParams">) {
  const params = await searchParams;
  const kind = KINDS.find((item) => item === one(params.kind)) ?? "departments";
  const options = await loadHrOptions();
  const items =
    kind === "templates"
      ? []
      : (await loadAdmin((api, token) => api.hrCatalog(token, kind, {}))).items;
  const label = kind === "templates" ? "Mẫu lương" : KIND_LABEL[kind];

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Danh mục lương</h1>
          <p className="text-sm text-muted-foreground">
            Phòng ban, chức vụ, loại lương, phụ cấp, khấu trừ và mẫu lương dùng khi thêm nhân viên.
          </p>
        </div>
        {kind === "templates" ? (
          <HrTemplateDialog template={null} options={options} />
        ) : (
          <HrCatalogDialog kind={kind} item={null} partners={options.partners} />
        )}
      </section>

      <ListCard
        label={label}
        toolbar={
          <FilterPill
            label="Danh mục"
            options={KINDS.map((item) => ({
              label: item === "templates" ? "Mẫu lương" : KIND_LABEL[item],
              href: `${routes.adminHrCatalog}?kind=${item}`,
              active: item === kind,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Tên", "Đối tác", "Cách tính", "Đang dùng", "Thao tác"]} />
        {kind === "templates" ? (
          options.templates.length === 0 ? (
            <EmptyRows>Chưa có mẫu lương nào.</EmptyRows>
          ) : (
            options.templates.map((item) => (
              <TableRow key={item.id} cols={COLS}>
                <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
                <span className="hidden truncate text-sm md:block">
                  {item.partnerName ?? "Dùng chung"}
                </span>
                <span className="hidden truncate text-sm md:block">
                  {item.salaryTypeName}, {formatMoney(item.baseAmount)}
                </span>
                <span className="hidden text-sm md:block">{item.used} nhân viên</span>
                <span className="flex items-center justify-end gap-2">
                  <HrTemplateDialog
                    key={`${item.id}-${item.name}-${item.baseAmount}`}
                    template={item}
                    options={options}
                  />
                  <HrDeleteButton op={{ op: "templateDelete", id: item.id }} label={item.name} />
                </span>
              </TableRow>
            ))
          )
        ) : items.length === 0 ? (
          <EmptyRows>Chưa có mục nào.</EmptyRows>
        ) : (
          items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                {!item.isActive && <StatusPill tone="neutral">Ngừng dùng</StatusPill>}
              </span>
              <span className="hidden truncate text-sm md:block">
                {item.partnerName ?? "Dùng chung"}
              </span>
              <span className="hidden truncate text-sm md:block">{describe(item)}</span>
              <span className="hidden text-sm md:block">{item.used}</span>
              <span className="flex items-center justify-end gap-2">
                <HrCatalogDialog
                  key={`${item.id}-${item.name}-${item.isActive}-${item.defaultAmount}`}
                  kind={kind}
                  item={item}
                  partners={options.partners}
                />
                <HrDeleteButton op={{ op: "catalogDelete", kind, id: item.id }} label={item.name} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}

export default function HrCatalogPage(props: PageProps<"/admin/hr/catalog">) {
  return (
    <Suspense>
      <Catalog searchParams={props.searchParams} />
    </Suspense>
  );
}
