import { createHash, randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Queue } from "bullmq";
import sharp from "sharp";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import type { media_files, Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  ensureDir,
  IMAGE_FORMATS,
  IMAGE_QUEUE,
  type ImageJobData,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_PIXELS,
  type MediaFilter,
  type PublicImageFolder,
  publicUrl,
  storageDirsOf,
} from "./media.constants.js";
import { syncMediaUsage } from "./media-usage.js";

/** Ảnh trả cho client: trạng thái xử lý + URL 3 cỡ (khi đã xong) + thông tin SEO */
export type MediaImageDto = {
  id: number;
  uuid: string;
  jobId: string | null;
  status: "processing" | "completed" | "failed";
  folder: string | null;
  originalName: string | null;
  width: number | null;
  height: number | null;
  urls: { large: string | null; medium: string | null; thumb: string | null };
  altText: string | null;
  title: string | null;
  caption: string | null;
  /** Đã gắn vào phòng, bài viết… (false: ảnh chưa dùng, sẽ bị cronjob dọn khi quá hạn) */
  isUsed: boolean;
  /** Byte của bản lớn (0 khi chưa xử lý xong) */
  size: number;
  checksum: string | null;
  /** Lý do lỗi khi `status = failed` */
  errorMessage: string | null;
  createdAt: string | null;
};

/** Ảnh trong danh sách thư viện: thêm người tải lên */
export type MediaListItemDto = MediaImageDto & { uploaderName: string | null };

export type MediaListQuery = {
  page: number;
  limit: number;
  q?: string;
  folder?: PublicImageFolder;
  status: MediaFilter;
};

/** Số ảnh theo từng nhóm trạng thái (cho các thẻ lọc của trang thư viện) */
export type MediaStats = Record<MediaFilter, number>;

export type MediaUsageDto = {
  kind: "room" | "post" | "seo" | "other";
  name: string;
  collection: string;
  position: number;
};

export type MediaMetaInput = {
  altText?: string | null;
  title?: string | null;
  caption?: string | null;
};

type UploadedFile = { buffer: Buffer; originalname: string; size: number };

/** Chữ ký đầu file của các định dạng nhận (không tin mime / đuôi file do trình duyệt gửi) */
function sniffFormat(buffer: Buffer): (typeof IMAGE_FORMATS)[number] | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")
    return "webp";
  const brand = buffer.toString("ascii", 4, 12);
  if (brand === "ftypavif" || brand === "ftypavis") return "avif";
  return null;
}

const isHeic = (buffer: Buffer) =>
  /^ftyp(heic|heix|hevc|mif1|msf1)/.test(buffer.toString("ascii", 4, 12));

/**
 * Ảnh công khai (API 1, bất đồng bộ): kiểm tra file, lưu file gốc vào `tmp/`, tạo dòng `media_files`
 * trạng thái `processing`, đẩy job vào hàng đợi rồi trả ngay. Worker (src/worker.ts) làm phần nặng.
 */
@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(IMAGE_QUEUE) private readonly queue: Queue<ImageJobData>,
  ) {}

  private get baseUrl() {
    return this.config.get("MEDIA_PUBLIC_URL", { infer: true });
  }

  toDto(row: media_files): MediaImageDto {
    const url = (path: string | null) =>
      row.status === "completed" ? publicUrl(this.baseUrl, path) : null;
    return {
      id: Number(row.id),
      uuid: row.uuid,
      jobId: row.job_id,
      status: row.status as MediaImageDto["status"],
      folder: row.folder,
      originalName: row.original_name,
      width: row.width === null ? null : Number(row.width),
      height: row.height === null ? null : Number(row.height),
      urls: {
        large: url(row.path_large),
        medium: url(row.path_medium),
        thumb: url(row.path_thumb),
      },
      altText: row.alt_text,
      title: row.title,
      caption: row.caption,
      isUsed: row.is_used,
      size: Number(row.size),
      checksum: row.checksum,
      errorMessage: row.error_message,
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  async uploadImage(
    file: UploadedFile | undefined,
    folder: PublicImageFolder,
    uploadedBy: string,
  ): Promise<MediaImageDto> {
    if (!file?.buffer?.length) throw apiError(400, "file_required", "Vui lòng chọn ảnh.");
    if (file.size > MAX_IMAGE_BYTES) {
      throw apiError(413, "file_too_large", "Ảnh quá lớn, tối đa 15 MB.");
    }
    const format = sniffFormat(file.buffer);
    if (!format) {
      throw apiError(
        415,
        "unsupported_image",
        isHeic(file.buffer)
          ? "Ảnh HEIC (iPhone) chưa hỗ trợ. Vui lòng đổi sang JPG rồi tải lại."
          : "Chỉ nhận ảnh JPG, PNG, WebP hoặc AVIF.",
      );
    }
    // Đọc header (nhẹ, không giải nén cả ảnh): chặn file hỏng và ảnh quá nhiều điểm ảnh
    const meta = await sharp(file.buffer, { limitInputPixels: MAX_IMAGE_PIXELS })
      .metadata()
      .catch(() => null);
    if (!meta?.width || !meta.height) {
      throw apiError(415, "invalid_image", "Ảnh bị hỏng hoặc không đọc được.");
    }
    if (meta.width * meta.height > MAX_IMAGE_PIXELS) {
      throw apiError(413, "image_too_large", "Ảnh quá nhiều điểm ảnh (tối đa 40 megapixel).");
    }

    const uuid = randomUUID();
    const dirs = storageDirsOf(this.config);
    await ensureDir(dirs.tmp);
    const tmpName = `${uuid}.${format === "jpeg" ? "jpg" : format}`;
    await writeFile(join(dirs.tmp, tmpName), file.buffer);

    const now = new Date();
    const row = await this.prisma.media_files.create({
      data: {
        uuid,
        disk: "public",
        folder,
        path: `tmp/${tmpName}`,
        file_name: tmpName,
        original_name: file.originalname.slice(0, 255),
        mime_type: `image/${format}`,
        size: BigInt(file.size),
        width: BigInt(meta.width),
        height: BigInt(meta.height),
        checksum: createHash("sha256").update(file.buffer).digest("hex"),
        status: "processing",
        uploaded_by: uploadedBy,
        created_at: now,
        updated_at: now,
      },
    });
    const job = await this.queue.add(
      "process",
      { mediaId: String(row.id) },
      { attempts: 3, backoff: { type: "exponential", delay: 5_000 }, removeOnComplete: 1000 },
    );
    const updated = await this.prisma.media_files.update({
      where: { id: row.id },
      data: { job_id: job.id ?? null },
    });
    return this.toDto(updated);
  }

  private async find(id: number) {
    const row = await this.prisma.media_files.findFirst({
      where: { id: BigInt(id), deleted_at: null, disk: "public" },
    });
    if (!row) throw apiError(404, "media_not_found", "Không tìm thấy ảnh.");
    return row;
  }

  /** API 2: hỏi trạng thái xử lý (giao diện gọi lặp tới khi `completed` / `failed`) */
  async get(id: number): Promise<MediaImageDto> {
    return this.toDto(await this.find(id));
  }

  /** Điều kiện lọc theo nhóm trạng thái của trang thư viện */
  private statusWhere(status: MediaFilter): Prisma.media_filesWhereInput {
    switch (status) {
      case "used":
        return { is_used: true };
      case "unused":
        return { is_used: false, status: "completed" };
      case "processing":
        return { status: "processing" };
      case "failed":
        return { status: "failed" };
      default:
        return {};
    }
  }

  /** Danh sách thư viện ảnh công khai: lọc trạng thái / thư mục, tìm theo tên, alt, title, phân trang */
  async list(query: MediaListQuery) {
    const base: Prisma.media_filesWhereInput = { deleted_at: null, disk: "public" };
    const where: Prisma.media_filesWhereInput = {
      ...base,
      ...this.statusWhere(query.status),
      ...(query.folder && { folder: query.folder }),
      ...(query.q && {
        OR: [
          { original_name: { contains: query.q, mode: "insensitive" } },
          { alt_text: { contains: query.q, mode: "insensitive" } },
          { title: { contains: query.q, mode: "insensitive" } },
        ],
      }),
    };
    const filters: MediaFilter[] = ["all", "used", "unused", "processing", "failed"];
    const [rows, total, counts] = await Promise.all([
      this.prisma.media_files.findMany({
        where,
        include: { users: { select: { full_name: true, email: true } } },
        orderBy: [{ created_at: { sort: "desc", nulls: "last" } }, { id: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.media_files.count({ where }),
      Promise.all(
        filters.map((key) =>
          this.prisma.media_files.count({ where: { ...base, ...this.statusWhere(key) } }),
        ),
      ),
    ]);
    const stats = Object.fromEntries(filters.map((key, i) => [key, counts[i]])) as MediaStats;
    const items: MediaListItemDto[] = rows.map(({ users, ...row }) => ({
      ...this.toDto(row),
      uploaderName: users?.full_name ?? users?.email ?? null,
    }));
    return { items, total, page: query.page, limit: query.limit, stats };
  }

  /** Nơi ảnh đang được dùng: gắn vào phòng, bài viết (media_attachments) hoặc làm ảnh chia sẻ (seo_metas) */
  async usage(id: number): Promise<{ items: MediaUsageDto[] }> {
    const row = await this.find(id);
    const [links, seo] = await Promise.all([
      this.prisma.media_attachments.findMany({
        where: { media_file_id: row.id },
        orderBy: [{ attachable_type: "asc" }, { sort_order: "asc" }],
      }),
      this.prisma.seo_metas.findMany({ where: { og_image_id: row.id } }),
    ]);
    const idsOf = (type: string) =>
      links.filter((link) => link.attachable_type === type).map((link) => link.attachable_id);
    const [rooms, posts] = await Promise.all([
      this.prisma.rooms.findMany({
        where: { id: { in: idsOf("room") } },
        select: { id: true, name: true },
      }),
      this.prisma.posts.findMany({
        where: { id: { in: idsOf("post") } },
        select: { id: true, title: true },
      }),
    ]);
    const roomName = new Map(rooms.map((room) => [room.id, room.name]));
    const postTitle = new Map(posts.map((post) => [post.id, post.title]));

    const items: MediaUsageDto[] = links.map((link) => {
      const kind =
        link.attachable_type === "room"
          ? "room"
          : link.attachable_type === "post"
            ? "post"
            : "other";
      const name =
        kind === "room"
          ? roomName.get(link.attachable_id)
          : kind === "post"
            ? postTitle.get(link.attachable_id)
            : undefined;
      return {
        kind,
        name: name ?? `${link.attachable_type} ${link.attachable_id}`,
        collection: link.collection,
        position: Number(link.sort_order) + 1,
      };
    });
    for (const meta of seo) {
      items.push({
        kind: "seo",
        name: `SEO ${meta.seoable_type} ${meta.seoable_id}`,
        collection: "og_image",
        position: 1,
      });
    }
    return { items };
  }

  /**
   * Xoá ảnh chưa dùng: dọn file trên disk rồi đánh dấu `deleted_at`. Từ chối khi ảnh đang được dùng hoặc
   * worker đang xử lý (xử lý xong mới xoá được).
   */
  async remove(id: number): Promise<void> {
    const row = await this.find(id);
    if (row.status === "processing") {
      throw apiError(409, "media_processing", "Ảnh đang được xử lý, vui lòng thử lại sau ít phút.");
    }
    const { items } = await this.usage(id);
    if (row.is_used || items.length > 0) {
      throw apiError(
        409,
        "media_in_use",
        "Ảnh đang được dùng, hãy gỡ khỏi phòng hoặc bài viết trước khi xoá.",
        { usedIn: items },
      );
    }
    await this.removeFiles(row);
    await this.prisma.media_files.update({
      where: { id: row.id },
      data: { deleted_at: new Date(), is_used: false, updated_at: new Date() },
    });
  }

  /** Xoá các file của ảnh: file gốc trong `tmp/` (nếu còn) và 3 cỡ WebP trong `public/` */
  async removeFiles(row: media_files): Promise<void> {
    const dirs = storageDirsOf(this.config);
    const targets = new Set<string>();
    if (row.path.startsWith("tmp/")) targets.add(join(dirs.tmp, basename(row.path)));
    else targets.add(join(dirs.public, row.path));
    for (const path of [row.path_large, row.path_medium, row.path_thumb]) {
      if (path) targets.add(join(dirs.public, path));
    }
    await Promise.all([...targets].map((target) => rm(target, { force: true })));
  }

  /** Tính lại `is_used` cho các ảnh (gọi sau khi gắn / gỡ ảnh ở nơi khác) */
  syncUsage(tx: Prisma.TransactionClient, ids: bigint[]) {
    return syncMediaUsage(tx, ids);
  }

  /** Cập nhật alt / title / caption (SEO ảnh) */
  async updateMeta(id: number, input: MediaMetaInput): Promise<MediaImageDto> {
    const row = await this.find(id);
    const updated = await this.prisma.media_files.update({
      where: { id: row.id },
      data: {
        alt_text: input.altText,
        title: input.title,
        caption: input.caption,
        updated_at: new Date(),
      },
    });
    return this.toDto(updated);
  }
}
