import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Queue } from "bullmq";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CLEANUP_BATCH,
  CLEANUP_CRON,
  CLEANUP_JOB,
  CLEANUP_SCHEDULER,
  IMAGE_QUEUE,
  ORPHAN_HOURS,
  STUCK_MINUTES,
  storageDirsOf,
  TMP_HOURS,
  TRASH_DAYS,
} from "./media.constants.js";
import { MediaService } from "./media.service.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type CleanupReport = {
  /** Ảnh kẹt "đang xử lý" quá lâu, đã đánh dấu lỗi */
  stuck: number;
  /** Ảnh chưa dùng quá hạn, đã chuyển vào thùng rác */
  orphans: number;
  /** Ảnh trong thùng rác quá hạn, đã xoá vĩnh viễn */
  purged: number;
  /** File gốc thừa trong `tmp/` đã xoá */
  tmpFiles: number;
};

/**
 * Dọn rác thư viện ảnh, chạy trong tiến trình worker theo lịch (mỗi đêm, một job lặp của BullMQ nên chỉ
 * một worker chạy dù có nhiều bản):
 * 1. ảnh "đang xử lý" quá lâu → đánh dấu lỗi;
 * 2. ảnh chưa dùng quá {@link ORPHAN_HOURS} giờ → chuyển vào thùng rác (khôi phục được);
 * 3. ảnh trong thùng rác quá {@link TRASH_DAYS} ngày → xoá vĩnh viễn;
 * 4. file gốc thừa trong `tmp/` quá {@link TMP_HOURS} giờ và không còn ảnh nào chờ xử lý → xoá.
 */
@Injectable()
export class MediaCleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(IMAGE_QUEUE) private readonly queue: Queue,
  ) {}

  /** Đăng ký (hoặc cập nhật) job lặp; gọi nhiều lần vẫn chỉ có một lịch */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      CLEANUP_SCHEDULER,
      { pattern: CLEANUP_CRON },
      { name: CLEANUP_JOB, data: {}, opts: { removeOnComplete: 20, removeOnFail: 50 } },
    );
    this.logger.log(`Đã đặt lịch dọn rác ảnh (${CLEANUP_CRON})`);
  }

  /**
   * Chạy cả bốn bước. `dryRun`: chỉ đếm những gì SẼ dọn, không đổi dòng dữ liệu hay xoá tệp nào
   * (dùng cho trang kiểm thử của admin).
   */
  async run(now = new Date(), dryRun = false): Promise<CleanupReport> {
    const report: CleanupReport = {
      stuck: await this.failStuck(now, dryRun),
      orphans: await this.trashOrphans(now, dryRun),
      purged: await this.purgeOldTrash(now, dryRun),
      tmpFiles: await this.removeStrayTmp(now, dryRun),
    };
    this.logger.log(`Dọn rác ảnh ${dryRun ? "(chạy thử) " : ""}xong: ${JSON.stringify(report)}`);
    return report;
  }

  private async failStuck(now: Date, dryRun: boolean): Promise<number> {
    const where = {
      disk: "public",
      deleted_at: null,
      status: "processing",
      updated_at: { lt: new Date(now.getTime() - STUCK_MINUTES * 60_000) },
    };
    if (dryRun) return this.prisma.media_files.count({ where });
    const result = await this.prisma.media_files.updateMany({
      where,
      data: {
        status: "failed",
        error_message: "Xử lý ảnh quá lâu, hãy xoá ảnh này và tải lại.",
        updated_at: now,
      },
    });
    return result.count;
  }

  private async trashOrphans(now: Date, dryRun: boolean): Promise<number> {
    const where = {
      disk: "public",
      deleted_at: null,
      is_used: false,
      status: { in: ["completed", "failed"] },
      created_at: { lt: new Date(now.getTime() - ORPHAN_HOURS * HOUR) },
    };
    if (dryRun) return Math.min(await this.prisma.media_files.count({ where }), CLEANUP_BATCH);
    const rows = await this.prisma.media_files.findMany({
      where,
      select: { id: true },
      take: CLEANUP_BATCH,
    });
    const result = await this.media.removeMany(rows.map((row) => Number(row.id)));
    return result.deleted.length;
  }

  private async purgeOldTrash(now: Date, dryRun: boolean): Promise<number> {
    const where = {
      disk: "public",
      deleted_at: { lt: new Date(now.getTime() - TRASH_DAYS * DAY) },
    };
    if (dryRun) return Math.min(await this.prisma.media_files.count({ where }), CLEANUP_BATCH);
    const rows = await this.prisma.media_files.findMany({
      where,
      select: { id: true },
      take: CLEANUP_BATCH,
    });
    const result = await this.media.purgeMany(rows.map((row) => Number(row.id)));
    return result.deleted.length;
  }

  private async removeStrayTmp(now: Date, dryRun: boolean): Promise<number> {
    const dir = storageDirsOf(this.config).tmp;
    const names = await readdir(dir).catch(() => [] as string[]);
    if (names.length === 0) return 0;
    // File còn được dòng "đang xử lý" tham chiếu thì giữ
    const waiting = await this.prisma.media_files.findMany({
      where: { status: "processing", path: { startsWith: "tmp/" } },
      select: { path: true },
    });
    const keep = new Set(waiting.map((row) => row.path.slice("tmp/".length)));
    let removed = 0;
    for (const name of names) {
      if (keep.has(name)) continue;
      const file = join(dir, name);
      const info = await stat(file).catch(() => null);
      if (!info?.isFile() || now.getTime() - info.mtimeMs < TMP_HOURS * HOUR) continue;
      if (!dryRun) await rm(file, { force: true });
      removed++;
    }
    return removed;
  }
}
