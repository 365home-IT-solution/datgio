import { createHash, randomUUID } from "node:crypto";
import { access, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { InjectQueue } from "@nestjs/bullmq";
import { HttpException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Queue } from "bullmq";
import sharp from "sharp";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import type { media_files, Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  decodeFileName,
  ensureDir,
  IMAGE_FORMATS,
  IMAGE_QUEUE,
  type ImageJobData,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_PIXELS,
  type MediaFilter,
  publicUrl,
  VARIANT_KEYS,
  type VariantKey,
  storageDirsOf,
  TRASH_EMPTY_MAX,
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
  /** Kích thước theo thiết bị đã tạo (desktop / tablet / mobile); cỡ chưa tạo là `null` */
  variants: Record<VariantKey, MediaVariantDto | null>;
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
  /** Có giá trị khi ảnh đang nằm trong thùng rác */
  deletedAt: string | null;
};

/** Một kích thước theo thiết bị. `original` = dùng luôn file gốc vì ảnh gốc không rộng hơn cỡ đích */
export type MediaVariantDto = {
  url: string;
  width: number;
  height: number;
  size: number;
  original: boolean;
};

type StoredVariant = { path: string; width: number; height: number; size: number };

/** Kết quả xoá nhiều ảnh: ảnh nào xoá được, ảnh nào bị bỏ qua và vì sao */
export type MediaBulkDeleteResult = {
  deleted: number[];
  skipped: { id: number; code: string; message: string }[];
};

/** Ảnh trong danh sách thư viện: thêm người tải lên */
export type MediaListItemDto = MediaImageDto & { uploaderName: string | null };

export type MediaListQuery = {
  page: number;
  limit: number;
  q?: string;
  /** Đường dẫn thư mục; lọc cả ảnh nằm trong các thư mục con */
  folder?: string;
  /** Chỉ ảnh nằm ngay trong `folder` (không gồm thư mục con) */
  direct?: boolean;
  status: MediaFilter;
};

/** Số ảnh theo từng nhóm trạng thái (cho các thẻ lọc của trang thư viện) */
export type MediaStats = Record<MediaFilter, number>;

export type MediaUsageDto = {
  /** Khoá để gỡ ảnh khỏi nơi này: `att:<id>`, `room-cover:<mã phòng>`, `post-featured:<mã bài>`, `seo:<id>` */
  key: string;
  kind: "room" | "court" | "category" | "post" | "seo" | "other";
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
    const stored = ((row.conversions as { variants?: Record<string, StoredVariant> } | null)
      ?.variants ?? {}) as Record<string, StoredVariant | undefined>;
    const variants = Object.fromEntries(
      VARIANT_KEYS.map((key) => {
        const variant = stored[key];
        const link = variant ? url(variant.path) : null;
        return [
          key,
          variant && link
            ? {
                url: link,
                width: variant.width,
                height: variant.height,
                size: variant.size,
                original: variant.path === row.path,
              }
            : null,
        ];
      }),
    ) as MediaImageDto["variants"];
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
      variants,
      altText: row.alt_text,
      title: row.title,
      caption: row.caption,
      isUsed: row.is_used,
      size: Number(row.size),
      checksum: row.checksum,
      errorMessage: row.error_message,
      createdAt: row.created_at?.toISOString() ?? null,
      deletedAt: row.deleted_at?.toISOString() ?? null,
    };
  }

  async uploadImage(
    file: UploadedFile | undefined,
    folder: string,
    uploadedBy: string,
    folderId?: number,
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

    // Tải lại đúng ảnh đó vào cùng thư mục (vd tải lại cả thư mục sau khi lỡ lỗi giữa chừng): trả ảnh đã có, không tạo trùng
    const checksum = createHash("sha256").update(file.buffer).digest("hex");
    const existing = await this.prisma.media_files.findFirst({
      where: {
        disk: "public",
        folder,
        checksum,
        deleted_at: null,
        status: { in: ["processing", "completed"] },
      },
      orderBy: { id: "asc" },
    });
    if (existing) return this.get(Number(existing.id));

    // Ảnh giữ nguyên file gốc nên kích thước lưu theo chiều hiển thị: EXIF xoay 90° (hướng 5-8) thì đổi chỗ rộng và cao
    const turned = (meta.orientation ?? 1) >= 5;
    const displayWidth = turned ? meta.height : meta.width;
    const displayHeight = turned ? meta.width : meta.height;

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
        media_folder_id: folderId === undefined ? null : BigInt(folderId),
        path: `tmp/${tmpName}`,
        file_name: tmpName,
        original_name: decodeFileName(file.originalname).slice(0, 255),
        mime_type: `image/${format}`,
        size: BigInt(file.size),
        width: BigInt(displayWidth),
        height: BigInt(displayHeight),
        checksum,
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

  /** Ảnh công khai còn dùng được (`trashed: true`: ảnh đang nằm trong thùng rác) */
  private async find(id: number, { trashed = false }: { trashed?: boolean } = {}) {
    const row = await this.prisma.media_files.findFirst({
      where: { id: BigInt(id), deleted_at: trashed ? { not: null } : null, disk: "public" },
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
    // Thùng rác chỉ gồm ảnh đã xoá mềm; mọi nhóm còn lại chỉ gồm ảnh chưa xoá
    if (status === "trash") return { deleted_at: { not: null } };
    const live = { deleted_at: null };
    switch (status) {
      case "used":
        return { ...live, is_used: true };
      case "unused":
        return { ...live, is_used: false, status: "completed" };
      case "processing":
        return { ...live, status: "processing" };
      case "failed":
        return { ...live, status: "failed" };
      default:
        return live;
    }
  }

  /** Danh sách thư viện ảnh công khai: lọc trạng thái / thư mục, tìm theo tên, alt, title, phân trang */
  async list(query: MediaListQuery) {
    const base: Prisma.media_filesWhereInput = { disk: "public" };
    const where: Prisma.media_filesWhereInput = {
      ...base,
      ...this.statusWhere(query.status),
      // Thư mục cha gồm cả ảnh của mọi thư mục con
      ...(query.folder &&
        (query.direct
          ? { folder: query.folder }
          : {
              AND: [
                { OR: [{ folder: query.folder }, { folder: { startsWith: `${query.folder}/` } }] },
              ],
            })),
      ...(query.q && {
        OR: [
          { original_name: { contains: query.q, mode: "insensitive" } },
          { alt_text: { contains: query.q, mode: "insensitive" } },
          { title: { contains: query.q, mode: "insensitive" } },
        ],
      }),
    };
    const filters: MediaFilter[] = ["all", "used", "unused", "processing", "failed", "trash"];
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
    const [links, seo, covers, courtCovers, categoryImages, featured] = await Promise.all([
      this.prisma.media_attachments.findMany({
        where: { media_file_id: row.id },
        orderBy: [{ attachable_type: "asc" }, { sort_order: "asc" }],
      }),
      this.prisma.seo_metas.findMany({ where: { og_image_id: row.id } }),
      this.prisma.rooms.findMany({
        where: { thumbnail_id: row.id },
        select: { id: true, name: true },
      }),
      this.prisma.courts.findMany({
        where: { thumbnail_id: row.id },
        select: { id: true, name: true },
      }),
      this.prisma.sport_categories.findMany({
        where: { image_id: row.id },
        select: { id: true, name: true },
      }),
      this.prisma.posts.findMany({
        where: { featured_image_id: row.id },
        select: { id: true, title: true },
      }),
    ]);
    const idsOf = (type: string) =>
      links.filter((link) => link.attachable_type === type).map((link) => link.attachable_id);
    const [rooms, courts, posts] = await Promise.all([
      this.prisma.rooms.findMany({
        where: { id: { in: idsOf("room") } },
        select: { id: true, name: true },
      }),
      this.prisma.courts.findMany({
        where: {
          id: {
            in: idsOf("court")
              .filter((value) => /^\d+$/.test(value))
              .map(BigInt),
          },
        },
        select: { id: true, name: true },
      }),
      this.prisma.posts.findMany({
        where: { id: { in: idsOf("post") } },
        select: { id: true, title: true },
      }),
    ]);
    const roomName = new Map(rooms.map((room) => [room.id, room.name]));
    const courtName = new Map(courts.map((court) => [String(court.id), court.name]));
    const postTitle = new Map(posts.map((post) => [post.id, post.title]));

    const items: MediaUsageDto[] = links.map((link) => {
      const kind =
        link.attachable_type === "room"
          ? "room"
          : link.attachable_type === "court"
            ? "court"
            : link.attachable_type === "post"
              ? "post"
              : "other";
      const name =
        kind === "room"
          ? roomName.get(link.attachable_id)
          : kind === "court"
            ? courtName.get(link.attachable_id)
            : kind === "post"
              ? postTitle.get(link.attachable_id)
              : undefined;
      return {
        key: `att:${link.id}`,
        kind,
        name: name ?? `${link.attachable_type} ${link.attachable_id}`,
        collection: link.collection,
        position: Number(link.sort_order) + 1,
      };
    });
    // Ảnh bìa / đại diện chỉ liệt kê riêng khi chưa nằm trong ảnh gắn của chính phòng / bài đó
    const attached = (type: string, targetId: string) =>
      links.some((link) => link.attachable_type === type && link.attachable_id === targetId);
    for (const room of covers) {
      if (attached("room", room.id)) continue;
      items.push({
        key: `room-cover:${room.id}`,
        kind: "room",
        name: room.name,
        collection: "cover",
        position: 1,
      });
    }
    for (const court of courtCovers) {
      if (attached("court", String(court.id))) continue;
      items.push({
        key: `court-cover:${court.id}`,
        kind: "court",
        name: court.name,
        collection: "cover",
        position: 1,
      });
    }
    for (const category of categoryImages) {
      items.push({
        key: `category-image:${category.id}`,
        kind: "category",
        name: category.name,
        collection: "image",
        position: 1,
      });
    }
    for (const post of featured) {
      if (attached("post", post.id)) continue;
      items.push({
        key: `post-featured:${post.id}`,
        kind: "post",
        name: post.title,
        collection: "featured",
        position: 1,
      });
    }
    for (const meta of seo) {
      items.push({
        key: `seo:${meta.id}`,
        kind: "seo",
        name: `SEO ${meta.seoable_type} ${meta.seoable_id}`,
        collection: "og_image",
        position: 1,
      });
    }
    return { items };
  }

  /**
   * Gỡ ảnh khỏi các nơi đã chọn (khoá lấy từ {@link usage}). Nếu ảnh là ảnh bìa phòng / ảnh đại diện bài thì chuyển
   * sang ảnh gắn kế tiếp (không còn thì để trống). Ảnh không bị xoá, chỉ tính lại trạng thái "đang dùng".
   */
  async detach(id: number, keys: string[]): Promise<{ detached: number }> {
    const row = await this.find(id);
    let detached = 0;
    await this.prisma.$transaction(async (tx) => {
      const touched: bigint[] = [row.id];
      for (const key of new Set(keys)) {
        const colon = key.indexOf(":");
        const kind = key.slice(0, colon);
        const ref = key.slice(colon + 1);
        if (kind === "att" && /^\d+$/.test(ref)) {
          const link = await tx.media_attachments.findFirst({
            where: { id: BigInt(ref), media_file_id: row.id },
          });
          if (!link) continue;
          await tx.media_attachments.delete({ where: { id: link.id } });
          const replacement = async () =>
            (
              await tx.media_attachments.findFirst({
                where: { attachable_type: link.attachable_type, attachable_id: link.attachable_id },
                orderBy: [{ sort_order: "asc" }, { id: "asc" }],
              })
            )?.media_file_id ?? null;
          if (link.attachable_type === "room") {
            const room = await tx.rooms.findUnique({ where: { id: link.attachable_id } });
            if (room?.thumbnail_id === row.id) {
              const next = await replacement();
              await tx.rooms.update({ where: { id: room.id }, data: { thumbnail_id: next } });
              if (next) touched.push(next);
            }
          } else if (link.attachable_type === "court" && /^\d+$/.test(link.attachable_id)) {
            const court = await tx.courts.findUnique({ where: { id: BigInt(link.attachable_id) } });
            if (court?.thumbnail_id === row.id) {
              const next = await replacement();
              await tx.courts.update({ where: { id: court.id }, data: { thumbnail_id: next } });
              if (next) touched.push(next);
            }
          } else if (link.attachable_type === "post") {
            const post = await tx.posts.findUnique({ where: { id: link.attachable_id } });
            if (post?.featured_image_id === row.id) {
              const next = await replacement();
              await tx.posts.update({ where: { id: post.id }, data: { featured_image_id: next } });
              if (next) touched.push(next);
            }
          }
          detached++;
        } else if (kind === "room-cover") {
          const result = await tx.rooms.updateMany({
            where: { id: ref, thumbnail_id: row.id },
            data: { thumbnail_id: null },
          });
          detached += result.count;
        } else if (kind === "court-cover" && /^\d+$/.test(ref)) {
          const result = await tx.courts.updateMany({
            where: { id: BigInt(ref), thumbnail_id: row.id },
            data: { thumbnail_id: null },
          });
          detached += result.count;
        } else if (kind === "category-image" && /^\d+$/.test(ref)) {
          const result = await tx.sport_categories.updateMany({
            where: { id: BigInt(ref), image_id: row.id },
            data: { image_id: null },
          });
          detached += result.count;
        } else if (kind === "post-featured") {
          const result = await tx.posts.updateMany({
            where: { id: ref, featured_image_id: row.id },
            data: { featured_image_id: null },
          });
          detached += result.count;
        } else if (kind === "seo" && /^\d+$/.test(ref)) {
          const result = await tx.seo_metas.updateMany({
            where: { id: BigInt(ref), og_image_id: row.id },
            data: { og_image_id: null },
          });
          detached += result.count;
        }
      }
      await syncMediaUsage(tx, touched);
    });
    return { detached };
  }

  /**
   * Chuyển ảnh chưa dùng vào thùng rác (xoá mềm: giữ nguyên file, đánh dấu `deleted_at`, khôi phục được).
   * Từ chối khi ảnh đang được dùng hoặc worker đang xử lý (xử lý xong mới xoá được).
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
    await this.prisma.media_files.update({
      where: { id: row.id },
      data: { deleted_at: new Date(), is_used: false, updated_at: new Date() },
    });
  }

  /** Khôi phục ảnh từ thùng rác. Từ chối nếu file ảnh đã bị xoá khỏi máy chủ (ảnh xoá bằng bản cũ) */
  async restore(id: number): Promise<void> {
    const row = await this.find(id, { trashed: true });
    const dirs = storageDirsOf(this.config);
    const file = row.path_large ?? row.path;
    const exists = await access(join(dirs.public, file)).then(
      () => true,
      () => false,
    );
    if (!exists) {
      throw apiError(
        409,
        "media_files_missing",
        "File ảnh đã bị xoá khỏi máy chủ nên không khôi phục được.",
      );
    }
    await this.prisma.media_files.update({
      where: { id: row.id },
      data: { deleted_at: null, updated_at: new Date() },
    });
  }

  /** Xoá vĩnh viễn ảnh trong thùng rác: dọn file trên disk rồi xoá hẳn dòng khỏi database */
  async purge(id: number): Promise<void> {
    const row = await this.find(id, { trashed: true });
    await this.removeFiles(row);
    await this.prisma.$transaction([
      // Ảnh trong thùng rác không còn được dùng; gỡ nốt các tham chiếu còn sót để xoá dòng không bị chặn
      this.prisma.media_attachments.deleteMany({ where: { media_file_id: row.id } }),
      this.prisma.seo_metas.updateMany({
        where: { og_image_id: row.id },
        data: { og_image_id: null },
      }),
      this.prisma.rooms.updateMany({
        where: { thumbnail_id: row.id },
        data: { thumbnail_id: null },
      }),
      this.prisma.courts.updateMany({
        where: { thumbnail_id: row.id },
        data: { thumbnail_id: null },
      }),
      this.prisma.sport_categories.updateMany({
        where: { image_id: row.id },
        data: { image_id: null },
      }),
      this.prisma.posts.updateMany({
        where: { featured_image_id: row.id },
        data: { featured_image_id: null },
      }),
      this.prisma.media_files.delete({ where: { id: row.id } }),
    ]);
  }

  /**
   * Chạy một thao tác cho từng ảnh: ảnh không làm được (đang dùng, đang xử lý, không còn...) bị bỏ qua kèm
   * lý do, các ảnh còn lại vẫn làm. Lỗi khác (vd mất kết nối database) thì dừng.
   */
  private async each(
    ids: number[],
    action: (id: number) => Promise<void>,
  ): Promise<MediaBulkDeleteResult> {
    const result: MediaBulkDeleteResult = { deleted: [], skipped: [] };
    for (const id of new Set(ids)) {
      try {
        await action(id);
        result.deleted.push(id);
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        const body = error.getResponse() as { code?: string; message?: string };
        result.skipped.push({
          id,
          code: body.code ?? "error",
          message: body.message ?? "Không làm được với ảnh này.",
        });
      }
    }
    return result;
  }

  /** Chuyển nhiều ảnh vào thùng rác (`deleted` = mã đã chuyển) */
  removeMany(ids: number[]) {
    return this.each(ids, (id) => this.remove(id));
  }

  /** Khôi phục nhiều ảnh từ thùng rác (`deleted` = mã đã khôi phục) */
  restoreMany(ids: number[]) {
    return this.each(ids, (id) => this.restore(id));
  }

  /** Xoá vĩnh viễn nhiều ảnh trong thùng rác (`deleted` = mã đã xoá hẳn) */
  purgeMany(ids: number[]) {
    return this.each(ids, (id) => this.purge(id));
  }

  /** Dọn sạch thùng rác: xoá vĩnh viễn mọi ảnh công khai đang nằm trong đó */
  async emptyTrash(): Promise<MediaBulkDeleteResult> {
    const rows = await this.prisma.media_files.findMany({
      where: { disk: "public", deleted_at: { not: null } },
      select: { id: true },
      take: TRASH_EMPTY_MAX,
    });
    return this.each(
      rows.map((row) => Number(row.id)),
      (id) => this.purge(id),
    );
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
    const variants = (row.conversions as { variants?: Record<string, StoredVariant> } | null)
      ?.variants;
    for (const variant of Object.values(variants ?? {})) {
      if (variant?.path && variant.path !== row.path) targets.add(join(dirs.public, variant.path));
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
