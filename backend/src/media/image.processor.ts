import { readFile, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { OnWorkerEvent, Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Job } from "bullmq";
import sharp from "sharp";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  ensureDir,
  IMAGE_QUEUE,
  IMAGE_SIZES,
  type ImageJobData,
  MAX_IMAGE_PIXELS,
  storageDirsOf,
  WORKER_CONCURRENCY,
} from "./media.constants.js";

/**
 * Worker xử lý ảnh (chạy ở tiến trình riêng `src/worker.ts`, không chạy trong API): đọc file gốc trong
 * `tmp/`, xoay đúng chiều theo EXIF rồi bỏ toàn bộ metadata (EXIF, GPS), nén WebP 3 cỡ vào
 * `public/<folder>/<năm>/<tháng>/`, cập nhật `media_files` thành `completed` (lỗi hết lượt thử: `failed`).
 */
@Processor(IMAGE_QUEUE, { concurrency: WORKER_CONCURRENCY })
export class ImageProcessor extends WorkerHost {
  private readonly logger = new Logger(ImageProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {
    super();
  }

  async process(job: Job<ImageJobData>) {
    const row = await this.prisma.media_files.findUnique({
      where: { id: BigInt(job.data.mediaId) },
    });
    if (!row || row.status === "completed") return;

    const dirs = storageDirsOf(this.config);
    // File gốc chờ xử lý nằm ở thư mục tmp (đường dẫn lưu trong database là `tmp/<tên file>`)
    const source = join(dirs.tmp, basename(row.path));
    const now = new Date();
    const subdir = `${row.folder ?? "misc"}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    await ensureDir(join(dirs.public, subdir));

    // Đọc file vào bộ nhớ rồi mới đưa cho sharp: sharp mở file trực tiếp sẽ giữ khoá trên Windows
    // (EBUSY khi xoá file gốc). Xoay theo EXIF; sharp không ghi metadata ra file đích (bỏ EXIF, GPS, ICC lạ)
    const input = await readFile(source);
    const base = sharp(input, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "error" }).rotate();
    const outputs: Record<string, { path: string; width: number; height: number; size: number }> =
      {};
    for (const size of IMAGE_SIZES) {
      const path = `${subdir}/${row.uuid}-${size.width}.webp`;
      const info = await base
        .clone()
        .resize({ width: size.width, withoutEnlargement: true })
        .webp({ quality: 80, effort: 4 })
        .toFile(join(dirs.public, path));
      outputs[size.key] = { path, width: info.width, height: info.height, size: info.size };
    }

    const large = outputs.large;
    await this.prisma.media_files.update({
      where: { id: row.id },
      data: {
        path: large.path,
        file_name: large.path.split("/").at(-1) ?? row.file_name,
        mime_type: "image/webp",
        size: BigInt(large.size),
        width: BigInt(large.width),
        height: BigInt(large.height),
        path_large: outputs.large.path,
        path_medium: outputs.medium.path,
        path_thumb: outputs.thumb.path,
        conversions: outputs,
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
