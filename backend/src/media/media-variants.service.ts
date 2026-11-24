import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import sharp from "sharp";
import type { Env } from "../config/env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  MAX_IMAGE_PIXELS,
  storageDirsOf,
  VARIANT_KEYS,
  VARIANT_SIZES,
  type VariantKey,
} from "./media.constants.js";
import { type MediaImageDto, MediaService } from "./media.service.js";

/** Kết quả tạo kích thước cho một ảnh: cỡ nào tạo mới, cỡ nào đã có sẵn, hoặc lỗi */
export type VariantResult = {
  id: number;
  created: VariantKey[];
  existing: VariantKey[];
  error: string | null;
  image: MediaImageDto | null;
};

type StoredVariant = { path: string; width: number; height: number; size: number };

/**
 * Tạo các kích thước ảnh theo thiết bị (desktop / tablet / mobile) từ file gốc. File gốc giữ nguyên; mỗi cỡ là một
 * file WebP cạnh file gốc (`<tên>-desktop.webp`), lưu trong `media_files.conversions.variants`. Ảnh gốc không rộng hơn
 * cỡ đích thì cỡ đó dùng luôn file gốc (không phóng to, không tạo file thừa).
 */
@Injectable()
export class MediaVariantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly media: MediaService,
  ) {}

  async generate(ids: number[], sizes: VariantKey[], force: boolean): Promise<VariantResult[]> {
    const results: VariantResult[] = [];
    for (const id of new Set(ids)) {
      results.push(await this.one(id, sizes.length ? sizes : VARIANT_KEYS, force));
    }
    return results;
  }

  private async one(id: number, sizes: VariantKey[], force: boolean): Promise<VariantResult> {
    const fail = (error: string): VariantResult => ({
      id,
      created: [],
      existing: [],
      error,
      image: null,
    });
    const row = await this.prisma.media_files.findFirst({
      where: { id: BigInt(id), disk: "public", deleted_at: null },
    });
    if (!row) return fail("Không tìm thấy ảnh.");
    if (row.status !== "completed") return fail("Ảnh chưa xử lý xong.");

    const dirs = storageDirsOf(this.config);
    const source = await readFile(join(dirs.public, row.path)).catch(() => null);
    if (!source) return fail("Không thấy file ảnh trên máy chủ.");

    const conversions = (
      row.conversions && typeof row.conversions === "object" ? row.conversions : {}
    ) as Record<string, unknown>;
    const variants = { ...((conversions.variants ?? {}) as Record<string, StoredVariant>) };

    const meta = await sharp(source, { limitInputPixels: MAX_IMAGE_PIXELS })
      .metadata()
      .catch(() => null);
    if (!meta?.width || !meta.height) return fail("Ảnh bị hỏng hoặc không đọc được.");
    const turned = (meta.orientation ?? 1) >= 5;
    const width = turned ? meta.height : meta.width;
    const height = turned ? meta.width : meta.height;

    const created: VariantKey[] = [];
    const existing: VariantKey[] = [];
    const stem = join(dirname(row.path), basename(row.path, extname(row.path)));
    try {
      for (const key of sizes) {
        const have = variants[key];
        if (have && !force) {
          existing.push(key);
          continue;
        }
        const target = VARIANT_SIZES[key];
        if (width <= target) {
          variants[key] = { path: row.path, width, height, size: Number(row.size) };
        } else {
          const output = await sharp(source, { limitInputPixels: MAX_IMAGE_PIXELS })
            .rotate()
            .resize({ width: target, withoutEnlargement: true })
            .webp({ quality: 82 })
            .toBuffer({ resolveWithObject: true });
          const path = `${stem}-${key}.webp`.split("\\").join("/");
          await writeFile(join(dirs.public, path), output.data);
          variants[key] = {
            path,
            width: output.info.width,
            height: output.info.height,
            size: output.info.size,
          };
        }
        created.push(key);
      }
    } catch (error) {
      return fail(
        error instanceof Error ? error.message.slice(0, 200) : "Không tạo được kích thước.",
      );
    }

    if (created.length) {
      await this.prisma.media_files.update({
        where: { id: row.id },
        data: {
          conversions: { ...conversions, variants } as Prisma.InputJsonValue,
          updated_at: new Date(),
        },
      });
    }
    const image = await this.media.get(id).catch(() => null);
    return { id, created, existing, error: null, image };
  }
}
