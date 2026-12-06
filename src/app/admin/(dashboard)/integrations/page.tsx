import type { Metadata } from "next";
import { loadAdmin } from "@/features/admin/admin-api";
import { IntegrationForm } from "@/features/admin/components/integration-form";
import { formatAgo, formatDateTime } from "@/features/admin/format";

export const metadata: Metadata = { title: "Cài đặt tích hợp" };

/**
 * Khoá và cấu hình các dịch vụ ngoài (PayOS, Zalo, Firebase, email, Telegram). Chỉ vai trò toàn quyền thấy trang này;
 * khoá bí mật được mã hoá khi lưu và không hiện lại.
 */
export default async function IntegrationsPage() {
  const [groups, directions] = await loadAdmin((api, token) =>
    Promise.all([api.integrationSettings(token), api.directionsQuota(token)]),
  );
  const quota = directions.quota;
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="text-xl font-semibold">Cài đặt tích hợp</h1>
        <p className="text-sm text-muted-foreground">
          Nhập khoá của các dịch vụ ngoài. Giá trị nhập ở đây được ưu tiên hơn biến môi trường; khoá
          bí mật không hiện lại sau khi lưu.
        </p>
      </section>
      {groups.map((group) => (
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
    </>
  );
}
