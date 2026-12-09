import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { schedulersEnabled } from "../common/schedulers.js";
import { WarehouseRentalsService } from "../warehouse/warehouse-rentals.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingRemindersService } from "./booking-reminders.service.js";
import { BookingsService, dateValue, vietnamNow } from "./bookings.service.js";

/** Chu kỳ chạy tác vụ nền: mỗi phút */
const INTERVAL_MS = 60_000;

/** Người thực hiện ghi trên đơn do hệ thống tự trả sân */
const SYSTEM_ACTOR = "system";

/**
 * Vòng đời đơn đặt sân chạy tự động (như `ExpirePaymentOrders` và `SyncOrderLifecycle` của 365sport), không cần có người
 * mở trang: huỷ đơn chờ thanh toán quá hạn (kèm dọn giữ chỗ và khoá giờ hết hạn) và tự trả sân cho đơn đã nhận sân mà
 * quá giờ kết thúc khung giờ cuối. Mọi thao tác chỉ cập nhật dòng còn đúng trạng thái cũ nên chạy lặp, hoặc nhiều tiến
 * trình cùng chạy, không làm sai dữ liệu.
 */
@Injectable()
export class BookingLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingLifecycleService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly reminders: BookingRemindersService,
    private readonly rentals: WarehouseRentalsService,
  ) {}

  onModuleInit() {
    if (!schedulersEnabled()) {
      this.logger.log("Vòng đời đơn: tắt (RUN_SCHEDULERS=false)");
      return;
    }
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    // Không giữ tiến trình sống chỉ vì bộ hẹn giờ (tắt server êm khi nhận tín hiệu dừng)
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Một lượt chạy; lượt trước chưa xong thì bỏ qua, lỗi chỉ ghi log để lượt sau chạy tiếp */
  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.runOnce();
      if (result.expired > 0 || result.checkedOut > 0 || result.reminded > 0) {
        this.logger.log(
          `Vòng đời đơn: huỷ ${result.expired} đơn quá hạn thanh toán, tự trả sân ${result.checkedOut} đơn, ${result.reminded} nhắc nhở mới`,
        );
      }
    } catch (error) {
      this.logger.error(
        "Vòng đời đơn chạy lỗi",
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  /** Chạy một lượt: trả về số đơn đã huỷ vì quá hạn và số đơn đã tự trả sân */
  async runOnce(now = new Date()) {
    const expired = await this.bookings.sweepExpired(now);
    const checkedOut = await this.autoCheckOut(now);
    const reminded = await this.reminders.run(now);
    return { expired, checkedOut, reminded };
  }

  /**
   * Đơn đã xác nhận và đã nhận sân mà mọi khung giờ còn hiệu lực đều đã kết thúc thì chuyển thành hoàn thành, ghi giờ trả
   * sân là lúc hệ thống xử lý và người trả sân là `system`.
   */
  async autoCheckOut(now = new Date()) {
    const today = vietnamNow(now);
    const where = {
      status: "confirmed",
      checked_in_at: { not: null },
      checked_out_at: null,
      court_booking_slots: {
        none: {
          status: "active",
          OR: [
            { slot_date: { gt: dateValue(today.date) } },
            { slot_date: dateValue(today.date), end_minute: { gt: today.minute } },
          ],
        },
      },
    };
    const due = await this.prisma.court_bookings.findMany({ where, select: { id: true } });
    if (due.length === 0) return 0;
    const ids = due.map((row) => row.id);
    const result = await this.prisma.court_bookings.updateMany({
      where: { ...where, id: { in: ids } },
      data: {
        status: "completed",
        checked_out_at: now,
        checked_out_by: SYSTEM_ACTOR,
        updated_at: now,
      },
    });
    // Đơn tự hoàn thành vì hết giờ: dụng cụ thuê kèm đơn được trả lại kho
    await this.prisma.$transaction((tx) => this.rentals.releaseBookings(tx, ids));
    return result.count;
  }
}
