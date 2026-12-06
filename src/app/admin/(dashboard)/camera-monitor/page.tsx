import type { Metadata } from "next";
import { CameraMonitor } from "@/features/camera/components/camera-monitor";
import { loadAdminCamera } from "@/features/camera/load";

export const metadata: Metadata = { title: "Xem camera" };

/** Xem trực tiếp, ghi hình thủ công và xem lại video của các camera đang bật */
export default async function CameraMonitorPage() {
  const cameras = await loadAdminCamera(async (api, token) => (await api.list(token)).items);
  const active = cameras.filter((camera) => camera.isActive);

  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Xem camera</h1>
        <p className="text-sm text-muted-foreground">
          Xem trực tiếp, ghi hình thủ công và xem lại video đã ghi. Luồng tự dừng sau 30 phút.
        </p>
      </section>
      <CameraMonitor cameras={active.map(({ id, name, courtName }) => ({ id, name, courtName }))} />
    </>
  );
}
