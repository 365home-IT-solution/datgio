import type { AuditRow } from "@/features/seo/seo-report";

/** Bộ lọc danh sách bài ở trang Kiểm tra SEO (`?view=` từ khối "Cần xử lý" của Tổng quan) */
export const SEO_VIEWS = {
  all: { label: "Tất cả", test: () => true },
  error: { label: "Cần sửa", test: (row: AuditRow) => row.errors > 0 },
  broken: { label: "Link hỏng", test: (row: AuditRow) => row.brokenLinks > 0 },
  noindex: { label: "Noindex", test: (row: AuditRow) => row.noindex },
} as const;

export type SeoView = keyof typeof SEO_VIEWS;

export const SEO_VIEW_KEYS = Object.keys(SEO_VIEWS) as SeoView[];

export const isSeoView = (value: unknown): value is SeoView =>
  typeof value === "string" && value in SEO_VIEWS;
