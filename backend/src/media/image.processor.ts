import { copyFile, rm } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Job } from "bullmq";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CLEANUP_JOB,
  ensureDir,
  IMAGE_QUEUE,
  type ImageJobData,
  slugify,
  storageDirsOf,
  WORKER_CONCURRENCY,
} from "./media.constants.js";
import { MediaCleanupService } from "./media-cleanup.service.js";

/**
 * Worker xử lý ảnh (chạy ở tiến trình riêng `src/worker.ts`, không chạy trong API): chuyển file gốc trong
 * `tmp/` vào `public/<folder>/<năm>/<tháng>/` và GIỮ NGUYÊN file (không nén, không đổi định dạng, không cắt cỡ,
 * không xoá metadata), đặt tên có nghĩa cho SEO, cập nhật `media_files` thành `completed` (lỗi hết lượt thử: `failed`).
 */
@Processor(IMAGE_QUEUE, { concurrency: WORKER_CONCURRENCY })
export class ImageProcessor extends WorkerHost {
  private readonly logger = new Logger(ImageProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly cleanup: MediaCleanupService,
  ) {
    super();
  }

  async process(job: Job<ImageJobData>) {
    // Job lặp hằng đêm: dọn rác, không phải xử lý ảnh
    if (job.name === CLEANUP_JOB) {
      await this.cleanup.run();
      return;
    }
    const row = await this.prisma.media_files.findUnique({
      where: { id: BigInt(job.data.mediaId) },
    });
    if (!row || row.status === "completed") return;

    const dirs = storageDirsOf(this.config);
    // File gốc chờ xử lý nằm ở thư mục tmp (đường dẫn lưu trong database là `tmp/<tên file>`)
    const source = join(dirs.tmp, basename(row.path));
    const now = new Date();
    const subdir = `${row.folder ?? "misc"}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    // Tên file có nghĩa cho SEO: tên ảnh gốc không dấu + 8 ký tự đầu của uuid (tránh trùng), giữ đuôi file gốc,
    // vd `phong-deluxe-view-bien-3f2a9c1b.jpg`; ảnh không có tên dùng `anh`
    const original = (row.original_name ?? "").replace(/\.[a-z0-9]{2,5}$/i, "");
    const seoName = `${slugify(original, 60) || "anh"}-${row.uuid.slice(0, 8)}`;
    const path = `${subdir}/${seoName}${extname(source).toLowerCase()}`;

    // Giữ nguyên file: chỉ sao chép byte nguyên vẹn (tmp và public có thể ở hai ổ đĩa khác nhau nên không đổi tên).
    // Một file duy nhất phục vụ cả ba cột path_large / path_medium / path_thumb để giao diện và SEO vẫn dùng được.
    await ensureDir(join(dirs.public, subdir));
    await copyFile(source, join(dirs.public, path));

    // Kích thước, dung lượng, định dạng giữ như lúc tải lên (đã đọc từ file gốc)
    await this.prisma.media_files.update({
      where: { id: row.id },
      data: {
        path,
        file_name: path.split("/").at(-1) ?? row.file_name,
        path_large: path,
        path_medium: path,
        path_thumb: path,
        conversions: {
          original: {
            path,
            width: Number(row.width ?? 0),
            height: Number(row.height ?? 0),
            size: Number(row.size),
          },
        },
        status: "completed",
        error_message: null,
        updated_at: new Date(),
      },
    });
    // Ảnh đã xử lý xong: xoá file gốc không được làm hỏng job (file thừa do bước dọn rác lo)
    await rm(source, { force: true }).catch((error: Error) =>
      this.logger.warn(`Không xoá được file gốc ${row.path}: ${error.message}`),
    );
  }

  /** Hết lượt thử thì đánh dấu `failed` để giao diện báo lỗi thay vì chờ mãi */
  @OnWorkerEvent("failed")
  async onFailed(job: Job<ImageJobData> | undefined, error: Error) {
    // Job dọn rác không có mediaId: chỉ ghi log lỗi
    if (job?.name === CLEANUP_JOB) {
      this.logger.warn(`Dọn rác ảnh lỗi: ${error.message}`);
      return;
    }
    if (!job) return;
    this.logger.warn(
      `Xử lý ảnh ${job.data.mediaId} lỗi (lần ${job.attemptsMade}): ${error.message}`,
    );
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    await this.prisma.media_files
      .update({
        where: { id: BigInt(job.data.mediaId) },
        data: {
          status: "failed",
          error_message: error.message.slice(0, 500),
          updated_at: new Date(),
        },
      })
      .catch(() => undefined);
  }
}
