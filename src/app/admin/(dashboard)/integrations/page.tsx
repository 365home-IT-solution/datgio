import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { IntegrationForm } from "@/features/admin/components/integration-form";
import { formatAgo, formatDateTime } from "@/features/admin/format";
import { SETTINGS_TABS } from "@/features/admin/settings-tabs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Cài đặt" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Cài đặt hệ thống chia tab theo module (Thanh toán, Zalo, Thông báo, Bản đồ, Đăng nhập); mỗi tab có địa chỉ riêng
 * `?tab=`. Chỉ vai trò toàn quyền thấy trang này; khoá bí mật được mã hoá khi lưu và không hiện lại.
 */
async function Settings({ searchParams }: Pick<PageProps<"/admin/integrations">, "searchParams">) {
  const params = await searchParams;
  const tab = SETTINGS_TABS.find((item) => item.key === one(params.tab)) ?? SETTINGS_TABS[0];
  const [groups, directions] = await loadAdmin((api, token) =>
    Promise.all([api.integrationSettings(token), api.directionsQuota(token)]),
  );
  const quota = directions.quota;
  const visible = groups.filter((group) => group.tab === tab.key);
  // Số khoá đã cấu hình / tổng số khoá của từng tab, để biết tab nào còn trống
  const progress = (key: string) => {
    const fields = groups.filter((group) => group.tab === key).flatMap((group) => group.fields);
    return { done: fields.filter((field) => field.hasValue).length, total: fields.length };
  };

  return (
    <>
      <section className="flex flex-col gap-4 rounded-3xl bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Cài đặt</h1>
          <p className="text-sm text-muted-foreground">
            Khoá và cấu hình các dịch vụ ngoài, chia theo module. Giá trị nhập ở đây được ưu tiên
            hơn biến môi trường; khoá bí mật không hiện lại sau khi lưu.
          </p>
        </div>
        <nav aria-label="Các nhóm cài đặt" className="flex gap-2 overflow-x-auto pb-1">
          {SETTINGS_TABS.map((item) => {
            const { done, total } = progress(item.key);
            const active = item.key === tab.key;
            return (
              <Link
                key={item.key}
                prefetch={false}
                href={`${routes.adminIntegrations}?tab=${item.key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors",
                  active
                    ? "border-foreground bg-foreground font-medium text-background"
                    : "hover:bg-muted/70",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    active ? "bg-background/20" : "bg-muted text-muted-foreground",
                  )}
                  title="Số khoá đã cấu hình"
                >
                  {done}/{total}
                </span>
              </Link>
            );
          })}
        </nav>
        <p className="text-sm text-muted-foreground">{tab.description}</p>
      </section>

      {visible.map((group) => (
        <section key={group.key} className="flex flex-col gap-4 rounded-3xl bg-background p-5">
          <div>
            <h2 className="text-base font-semibold">{group.title}</h2>
            <p className="text-sm text-muted-foreground">{group.description}</p>
          </div>
          {group.key === "directions" && (
            <p className="text-sm text-muted-foreground">
              {quota
                ? `Còn ${quota.remaining}/${quota.limit} lượt${
                    quota.resetAt ? ` (làm mới lúc ${formatDateTime(quota.resetAt)})` : ""
                  }, cập nhật ${formatAgo(quota.checkedAt)}.`
                : "Chưa có dữ liệu lượt dùng: sẽ tự cập nhật sau lần dẫn đường đầu tiên qua OpenRouteService."}
            </p>
          )}
          <IntegrationForm group={group} />
        </section>
      ))}

      {tab.key === "payment" && (
        <section className="rounded-3xl bg-background p-5 text-sm text-muted-foreground">
          Tài khoản ngân hàng nhận tiền chuyển khoản của từng cơ sở nhập ở{" "}
          <Link prefetch={false} href={routes.adminBankAccounts} className="underline">
            Tài khoản ngân hàng
          </Link>
          .
        </section>
      )}
    </>
  );
}

export default function IntegrationsPage(props: PageProps<"/admin/integrations">) {
  return (
    <Suspense>
      <Settings searchParams={props.searchParams} />
    </Suspense>
  );
}
