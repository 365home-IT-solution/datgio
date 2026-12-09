import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { schedulersEnabled } from "../common/schedulers.js";
import { PartnerSubscriptionsService } from "./partner-subscriptions.service.js";

/** Nhắc hạn và hết hạn tính theo ngày nên mỗi giờ chạy một lần là đủ */
const INTERVAL_MS = 3_600_000;

/** Tác vụ nền của gói dịch vụ (như lịch `subscriptions:process` của 365sport): nhắc hạn, báo hết hạn, tạo giao dịch gia hạn */
@Injectable()
export class SubscriptionLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionLifecycleService.name);
  private timer: NodeJS.Timeout | null = null;
  private first: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly subscriptions: PartnerSubscriptionsService) {}

  onModuleInit() {
    if (!schedulersEnabled()) {
      this.logger.log("Gói đối tác: tắt (RUN_SCHEDULERS=false)");
      return;
    }
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.timer.unref();
    this.first = setTimeout(() => void this.tick(), 30_000);
    this.first.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.first) clearTimeout(this.first);
    this.timer = null;
    this.first = null;
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const stats = await this.subscriptions.processDaily();
      if (stats.reminders + stats.expiredNotified + stats.renewals > 0) {
        this.logger.log(
          `Gói dịch vụ: nhắc ${stats.reminders}, báo hết hạn ${stats.expiredNotified}, tạo gia hạn ${stats.renewals}`,
        );
      }
    } catch (error) {
      this.logger.error(`Tác vụ gói dịch vụ lỗi: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
