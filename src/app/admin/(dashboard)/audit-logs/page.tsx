import type { Metadata } from "next";
import Link from "next/link";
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
import { moduleLabel } from "@/features/admin/audit-modules";
import { formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Nhật ký thao tác" };

const COLS = "md:grid-cols-[9rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.6fr)_8rem]";
const ACTIONS = [
  { value: "", label: "Mọi hành động" },
  { value: "create", label: "Tạo" },
  { value: "update", label: "Sửa" },
  { value: "delete", label: "Xoá" },
] as const;
const ACTION_LABEL: Record<string, string> = { create: "Tạo", update: "Sửa", delete: "Xoá" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Tóm tắt giá trị đã gửi lên: vài khoá đầu dạng `khoá: giá trị` */
function summarize(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  return Object.entries(value as Record<string, unknown>)
    .slice(0, 4)
    .map(([key, item]) => `${key}: ${typeof item === "object" ? "..." : String(item)}`)
    .join(" · ");
}

/**
 * Nhật ký thao tác của quản trị (như AuditLog của 365sport): ai tạo, sửa hoặc xoá gì, lúc nào, từ địa chỉ nào. Lọc theo
 * mô-đun và hành động.
 */
export default async function AuditLogsPage({ searchParams }: PageProps<"/admin/audit-logs">) {
  const params = await searchParams;
  const moduleName = one(params.module) ?? "";
  const action = ACTIONS.find((item) => item.value === one(params.action))?.value ?? "";
  const page = Math.max(1, Number(one(params.page)) || 1);
  const day = (value: string | undefined) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  const from = day(one(params.from));
  const to = day(one(params.to));
  const data = await loadAdmin((api, token) =>
    api.auditLogs(token, {
      module: moduleName || undefined,
      action: action || undefined,
      from: from || undefined,
      to: to || undefined,
      page,
    }),
  );
  const link = (next: { module?: string; action?: string; page?: number }) => {
    const query = new URLSearchParams();
    const m = next.module ?? moduleName;
    const a = next.action ?? action;
    if (m) query.set("module", m);
    if (a) query.set("action", a);
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    if (next.page && next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `${routes.adminAuditLogs}?${text}` : routes.adminAuditLogs;
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Nhật ký thao tác</h1>
        <p className="text-sm text-muted-foreground">
          Mọi thao tác tạo, sửa, xoá của quản trị và nhân viên. Mật khẩu và mã bí mật không được
          ghi.
        </p>
      </section>

      <ListCard
        label="Nhật ký thao tác"
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <form action={routes.adminAuditLogs} className="flex flex-wrap items-center gap-2">
              {moduleName && <input type="hidden" name="module" value={moduleName} />}
              {action && <input type="hidden" name="action" value={action} />}
              <input
                type="date"
                name="from"
                defaultValue={from}
                aria-label="Từ ngày"
                className="h-10 rounded-full border bg-background px-4 text-sm"
              />
              <input
                type="date"
                name="to"
                defaultValue={to}
                aria-label="Đến ngày"
                className="h-10 rounded-full border bg-background px-4 text-sm"
              />
              <button
                type="submit"
                className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-muted"
              >
                Lọc ngày
              </button>
            </form>
            <FilterPill
              label="Hành động"
              options={ACTIONS.map((item) => ({
                label: item.label,
                href: link({ action: item.value, page: 1 }),
                active: item.value === action,
              }))}
            />
            <FilterPill
              label="Mô-đun"
              options={[
                {
                  label: "Mọi mô-đun",
                  href: link({ module: "", page: 1 }),
                  active: moduleName === "",
                },
                ...data.modules.map((name) => ({
                  label: moduleLabel(name),
                  href: link({ module: name, page: 1 }),
                  active: name === moduleName,
                })),
              ]}
            />
          </div>
        }
      >
        <TableHead
          cols={COLS}
          labels={["Thời gian", "Người làm", "Hành động", "Nội dung", "Địa chỉ"]}
        />
        {data.items.length === 0 ? (
          <EmptyRows>Chưa có thao tác nào khớp bộ lọc.</EmptyRows>
        ) : (
          data.items.map((item) => (
            <TableRow key={item.id} cols={COLS}>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatDateTime(item.createdAt)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.userName}</span>
                <span className="block truncate text-xs text-muted-foreground">{item.role}</span>
              </span>
              <span className="min-w-0">
                <StatusPill tone={item.action === "delete" ? "bad" : "neutral"}>
                  {ACTION_LABEL[item.action] ?? item.action}
                </StatusPill>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {moduleLabel(item.module)}
                  {item.targetId ? ` #${item.targetId}` : ""}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{item.targetLabel ?? ""}</span>
                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer truncate">{summarize(item.newValues)}</summary>
                  <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-muted p-3 text-[11px] whitespace-pre-wrap">
                    {JSON.stringify(item.newValues, null, 2)}
                  </pre>
                </details>
              </span>
              <span className="hidden truncate text-xs text-muted-foreground md:block">
                {item.ip ?? ""}
              </span>
            </TableRow>
          ))
        )}
        <nav
          aria-label="Phân trang"
          className="flex items-center justify-between gap-3 px-2 pt-4 text-sm"
        >
          <span className="text-muted-foreground">
            Trang {data.page}/{pages} · {data.total} dòng
          </span>
          <span className="flex gap-3">
            {data.page > 1 && (
              <Link prefetch={false} href={link({ page: data.page - 1 })} className="underline">
                Trang trước
              </Link>
            )}
            {data.page < pages && (
              <Link prefetch={false} href={link({ page: data.page + 1 })} className="underline">
                Trang sau
              </Link>
            )}
          </span>
        </nav>
      </ListCard>
    </>
  );
}
