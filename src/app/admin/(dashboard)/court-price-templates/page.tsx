import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { PriceTemplateRowActions } from "@/features/admin/components/price-template-actions";
import { formatMoney } from "@/features/admin/format";
import type { PriceTemplate } from "@/types/admin";

export const metadata: Metadata = { title: "Mẫu giá" };

const STATUSES = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang bật" },
  { value: "inactive", label: "Đang tắt" },
] as const;

const COLS = "md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.2fr)_7rem_minmax(0,1.7fr)]";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** "6 khung giờ · 2 cột · 120.000đ - 200.000đ" */
function summarize(template: PriceTemplate): string {
  const prices = template.table.rows.flatMap((row) =>
    row.prices[0] === null ? [] : [row.prices[0]],
  );
  const range = prices.length
    ? ` · ${formatMoney(Math.min(...prices))} - ${formatMoney(Math.max(...prices))}`
    : "";
  return `${template.table.rows.length} khung giờ · ${template.table.columns.length} cột${range}`;
}

/**
 * Mẫu giá (Price Template của 365sport): bộ cột giá và khung giờ dựng sẵn, áp vào bảng giá của sân bằng cách thay thế hoặc
 * gộp. Sửa mẫu về sau không đổi sân đã áp.
 */
export default async function PriceTemplatesPage({
  searchParams,
}: PageProps<"/admin/court-price-templates">) {
  const params = await searchParams;
  const status = STATUSES.find((item) => item.value === one(params.status))?.value ?? "all";
  const [templates, courts] = await loadAdmin((api, token) =>
    Promise.all([api.priceTemplates(token, { status }), api.courts(token, { limit: 100 })]),
  );
  const courtOptions = courts.items.map((court) => ({ id: court.id, name: court.name }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Mẫu giá</h1>
          <p className="text-sm text-muted-foreground">
            Bộ cột giá và khung giờ dựng sẵn. Áp vào sân để chép giá sang bảng giá của sân; sửa mẫu
            về sau không đổi sân đã áp.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminPriceTemplateNew}>
            <Plus aria-hidden />
            Thêm mẫu giá
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách mẫu giá"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={STATUSES.map((item) => ({
              label: item.label,
              href:
                item.value === "all"
                  ? routes.adminPriceTemplates
                  : `${routes.adminPriceTemplates}?status=${item.value}`,
              active: item.value === status,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Tên", "Thuộc", "Nội dung", "Trạng thái", "Thao tác"]} />
        {templates.length === 0 ? (
          <EmptyRows>
            {status === "all" ? "Chưa có mẫu giá nào." : "Không có mẫu giá nào khớp bộ lọc."}
          </EmptyRows>
        ) : (
          templates.map((template) => (
            <TableRow key={template.id} cols={COLS}>
              <span className="min-w-0">
                <Link
                  prefetch={false}
                  href={routes.adminPriceTemplate(template.id)}
                  className="block truncate text-sm font-medium underline-offset-2 hover:underline"
                >
                  {template.name}
                </Link>
                {template.note && (
                  <span className="block truncate text-xs text-muted-foreground">
                    {template.note}
                  </span>
                )}
                <span className="mt-1 block md:hidden">
                  <StatusPill tone={template.isActive ? "good" : "neutral"}>
                    {template.isActive ? "Đang bật" : "Đang tắt"}
                  </StatusPill>
                </span>
              </span>
              <span className="hidden truncate text-sm md:block">
                {template.isSystem ? "Hệ thống" : (template.partner?.name ?? "Đối tác")}
              </span>
              <span className="hidden truncate text-sm tabular-nums md:block">
                {summarize(template)}
              </span>
              <span className="hidden md:block">
                <StatusPill tone={template.isActive ? "good" : "neutral"}>
                  {template.isActive ? "Đang bật" : "Đang tắt"}
                </StatusPill>
              </span>
              <PriceTemplateRowActions
                id={template.id}
                name={template.name}
                isActive={template.isActive}
                courts={courtOptions}
              />
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
