import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import { AlertAcknowledge } from "@/features/camera/components/alert-acknowledge";
import { loadAdminCamera } from "@/features/camera/load";

export const metadata: Metadata = { title: "Cảnh báo camera" };

const COLS = "md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_10rem_9rem_10rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const STATUS = { open: "Chưa xử lý", acknowledged: "Đã xử lý", all: "Tất cả" } as const;

/** Cảnh báo người lạ ngoài giờ mở cửa do camera ghi lại; nhân viên xác nhận đã kiểm tra (như CameraAlertResource) */
export default async function CameraAlertsPage({
  searchParams,
}: PageProps<"/admin/camera-alerts">) {
  const params = await searchParams;
  const raw = one(params.status);
  const status = raw === "acknowledged" || raw === "all" ? raw : "open";
  const page = Number(one(params.page)) || 1;
  const result = await loadAdminCamera((api, token) => api.alerts(token, { status, page }));
  const pages = Math.max(1, Math.ceil(result.total / result.limit));
  const link = (target: { status?: string; page?: number }) => {
    const next = new URLSearchParams();
    const nextStatus = target.status ?? status;
    if (nextStatus !== "open") next.set("status", nextStatus);
    if (target.page && target.page > 1) next.set("page", String(target.page));
    const text = next.toString();
    return text ? `${routes.adminCameraAlerts}?${text}` : routes.adminCameraAlerts;
  };

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Cảnh báo camera</h1>
          <p className="text-sm text-muted-foreground">
            {result.open > 0
              ? `${result.open} cảnh báo chưa xử lý.`
              : "Không có cảnh báo nào chưa xử lý."}
          </p>
        </div>
      </section>

      <ListCard
        label="Danh sách cảnh báo"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((value) => ({
              label: STATUS[value],
              href: link({ status: value, page: 1 }),
              active: status === value,
            }))}
          />
        }
      >
        <TableHead cols={COLS} labels={["Camera", "Sân", "Thời điểm", "Trạng thái", ""]} />
        {result.items.length === 0 ? (
          <EmptyRows>Không có cảnh báo.</EmptyRows>
        ) : (
          result.items.map((alert) => (
            <TableRow key={alert.id} cols={COLS}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{alert.cameraName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  Phát hiện: {alert.label === "person" ? "người" : alert.label}
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">{alert.courtName}</span>
              <span className="hidden text-sm md:block">{formatDateTime(alert.detectedAt)}</span>
              <span>
                <StatusPill tone={alert.acknowledgedAt ? "good" : "warn"}>
                  {alert.acknowledgedAt ? "Đã xử lý" : "Chưa xử lý"}
                </StatusPill>
              </span>
              <span className="flex justify-end">
                {alert.acknowledgedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(alert.acknowledgedAt)}
                  </span>
                ) : (
                  <AlertAcknowledge alertId={alert.id} label={alert.cameraName} />
                )}
              </span>
            </TableRow>
          ))
        )}
      </ListCard>

      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-3 px-2 text-sm">
          {result.page > 1 && (
            <Link prefetch={false} href={link({ page: result.page - 1 })} className="underline">
              Trang trước
            </Link>
          )}
          <span className="text-muted-foreground">
            Trang {result.page}/{pages}
          </span>
          {result.page < pages && (
            <Link prefetch={false} href={link({ page: result.page + 1 })} className="underline">
              Trang sau
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
