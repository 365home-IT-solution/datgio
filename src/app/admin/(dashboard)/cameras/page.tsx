import type { Metadata } from "next";
import { routes } from "@/constants/routes";
import {
  EmptyRows,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { CameraDelete, CameraDialog } from "@/features/camera/components/camera-dialog";
import { CameraSettingsForm } from "@/features/camera/components/camera-settings-form";
import { loadAdminCamera } from "@/features/camera/load";
import { requireAdmin } from "@/features/auth/session";
import { adminApi } from "@/services/backend/admin";
import Link from "next/link";

export const metadata: Metadata = { title: "Camera an ninh" };

const COLS = "md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_9rem_8rem_12rem]";

/** Camera an ninh theo sân (như CameraResource của 365sport): kết nối Frigate, danh sách camera, cảnh báo ngoài giờ */
export default async function CamerasPage() {
  // Cấu hình Frigate và cảnh báo dùng chung cả hệ thống: chỉ admin, đối tác chỉ quản lý camera của sân mình
  const partner = (await requireAdmin()).kind === "partner";
  const { cameras, settings, courts } = await loadAdminCamera(async (api, token) => {
    const [list, savedSettings, courtList] = await Promise.all([
      api.list(token),
      partner ? Promise.resolve(null) : api.settings(token),
      adminApi.courts(token, { limit: 100 }),
    ]);
    return { cameras: list.items, settings: savedSettings, courts: courtList.items };
  });
  const courtOptions = courts.map((court) => ({ id: court.id, name: court.name }));

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Camera an ninh</h1>
          <p className="text-sm text-muted-foreground">
            Camera giám sát theo sân. Xem trực tiếp qua go2rtc/Frigate của đối tác; hệ thống chỉ
            quét và ghi cảnh báo người lạ ngoài giờ mở cửa.
            {!partner && (
              <>
                {" "}
                <Link prefetch={false} href={routes.adminCameraAlerts} className="underline">
                  Xem cảnh báo
                </Link>
              </>
            )}
          </p>
        </div>
        <CameraDialog camera={null} courts={courtOptions} />
      </section>

      {settings && (
        <CameraSettingsForm
          key={`${settings.baseUrl}-${settings.hasPassword}`}
          settings={settings}
        />
      )}

      <ListCard label="Danh sách camera">
        <TableHead cols={COLS} labels={["Camera", "Sân", "Nguồn", "Cảnh báo", "Trạng thái", ""]} />
        {cameras.length === 0 ? (
          <EmptyRows>Chưa có camera nào.</EmptyRows>
        ) : (
          cameras.map((camera) => (
            <TableRow key={camera.id} cols={COLS}>
              <span className="min-w-0 truncate text-sm font-medium">{camera.name}</span>
              <span className="hidden min-w-0 truncate text-sm md:block">{camera.courtName}</span>
              <span className="hidden min-w-0 truncate font-mono text-sm md:block">
                {camera.streamKey}
              </span>
              <span className="hidden text-sm md:block">
                {camera.alertEnabled ? `${camera.alertStart} - ${camera.alertEnd}` : "Tắt"}
              </span>
              <span>
                <StatusPill tone={camera.isActive ? "good" : "neutral"}>
                  {camera.isActive ? "Hoạt động" : "Đã tắt"}
                </StatusPill>
              </span>
              <span className="flex items-center justify-end gap-2">
                <CameraDialog
                  key={`${camera.id}-${camera.createdAt}-${camera.name}-${camera.isActive}-${camera.alertStart}-${camera.alertEnd}`}
                  camera={camera}
                  courts={courtOptions}
                />
                <CameraDelete camera={camera} />
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
