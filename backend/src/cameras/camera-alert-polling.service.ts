import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { schedulersEnabled } from "../common/schedulers.js";
import { vietnamNow } from "../bookings/bookings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { CamerasService } from "./cameras.service.js";
import { frigateEvents } from "./frigate-client.js";

/** Chu kỳ quét: mỗi phút (như lịch `PollCameraAlertsCommand` của 365sport) */
const INTERVAL_MS = 60_000;
/** Lần quét đầu của camera chưa từng quét chỉ lấy sự kiện 10 phút gần nhất */
const FIRST_LOOKBACK_MS = 10 * 60_000;

/** Phút hiện tại nằm trong khung giờ cảnh báo; hỗ trợ khung qua đêm (vd 22:00 đến 06:00) */
export function withinAlertWindow(current: number, start: number | null, end: number | null) {
  if (start === null || end === null) return false;
  return start <= end ? current >= start && current <= end : current >= start || current <= end;
}

/**
 * Quét định kỳ camera đang bật cảnh báo, đang trong khung giờ ngoài giờ mở cửa: hỏi Frigate các sự kiện "người" mới và
 * ghi mỗi sự kiện thành một cảnh báo (không trùng nhờ khoá camera + mã sự kiện). Frigate không phản hồi thì chỉ bỏ qua
 * lượt đó, không làm hỏng vòng quét.
 */
@Injectable()
export class CameraAlertPollingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CameraAlertPollingService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cameras: CamerasService,
  ) {}

  onModuleInit() {
    if (!schedulersEnabled()) {
      this.logger.log("Cảnh báo camera: tắt (RUN_SCHEDULERS=false)");
      return;
    }
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const created = await this.runOnce();
      if (created > 0) this.logger.log(`Camera: ${created} cảnh báo mới`);
    } catch (error) {
      this.logger.error("Quét camera lỗi", error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }

  /** Một lượt quét; trả về số cảnh báo mới */
  async runOnce(now = new Date()) {
    const connection = await this.cameras.connection();
    if (!connection) return 0;
    const cameras = await this.prisma.court_cameras.findMany({
      where: { is_active: true, alert_enabled: true },
    });
    const minute = vietnamNow(now).minute;
    let created = 0;
    for (const camera of cameras) {
      if (!withinAlertWindow(minute, camera.alert_start_minute, camera.alert_end_minute)) continue;
      const since = camera.alert_last_checked_at ?? new Date(now.getTime() - FIRST_LOOKBACK_MS);
      const events = await frigateEvents(
        connection,
        camera.frigate_camera_name || camera.stream_key,
        since,
      );
      // Frigate không phản hồi: không đánh dấu đã quét để lượt sau lấy lại đúng khoảng này
      if (!Array.isArray(events)) continue;
      await this.prisma.court_cameras.update({
        where: { id: camera.id },
        data: { alert_last_checked_at: now },
      });
      for (const event of events) {
        if (!event.id) continue;
        const added = await this.prisma.court_camera_alerts.createMany({
          data: [
            {
              camera_id: camera.id,
              frigate_event_id: event.id,
              detected_at: event.start_time ? new Date(event.start_time * 1000) : now,
              label: event.label ?? "person",
            },
          ],
          skipDuplicates: true,
        });
        created += added.count;
      }
    }
    return created;
  }
}
