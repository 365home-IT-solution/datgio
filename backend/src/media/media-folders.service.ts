import { readdir, rmdir } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { HttpException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import type { media_folders } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  FOLDER_PATH,
  MAX_FOLDER_DEPTH,
  MAX_FOLDER_PATH,
  MAX_FOLDER_SEGMENT,
  PUBLIC_IMAGE_FOLDERS,
  RESERVED_FOLDER_SEGMENTS,
  slugify,
  storageDirsOf,
  SYSTEM_FOLDER_LABELS,
} from "./media.constants.js";

/** Thư mục ảnh công khai trả cho client. Thư mục con nối với cha bằng `parentId`; `path` là đường dẫn đầy đủ */
export type MediaFolderDto = {
  id: number;
  /** Đoạn đường dẫn của riêng thư mục này (không dấu, dùng trong URL ảnh) */
  name: string;
  /** Đường dẫn đầy đủ từ gốc, vd `rooms/phong-deluxe` (giá trị của `media_files.folder`) */
  path: string;
  /** Tên hiển thị (có dấu) */
  label: string;
  parentId: number | null;
  /** 1 = thư mục gốc */
  depth: number;
  /** Thư mục hệ thống (gốc có sẵn), không xoá được */
  system: boolean;
  /** Ảnh nằm trực tiếp trong thư mục (không tính thùng rác) */
  imageCount: number;
  /** Ảnh của thư mục này đang nằm trong thùng rác */
  trashCount: number;
  /** Ảnh trong thư mục này và mọi thư mục con (không tính thùng rác) */
  totalCount: number;
  childCount: number;
  createdAt: string | null;
};

export type FolderBulkResult = {
  deleted: number[];
  skipped: { id: number; code: string; message: string }[];
};

const isSystemRoot = (row: Pick<media_folders, "name" | "parent_id">) =>
  row.parent_id === null && (PUBLIC_IMAGE_FOLDERS as readonly string[]).includes(row.name);

/** Xoá các thư mục rỗng (kể cả lồng nhau) từ dưới lên; thư mục còn tệp thì giữ nguyên */
async function pruneEmpty(dir: string): Promise<boolean> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => null);
  if (!entries) return false;
  let remaining = entries.length;
  for (const entry of entries) {
    if (entry.isDirectory() && (await pruneEmpty(join(dir, entry.name)))) remaining--;
  }
  if (remaining > 0) return false;
  await rmdir(dir).catch(() => undefined);
  return true;
}

/**
 * Thư mục ảnh công khai, có quan hệ cha - con (bảng `media_folders`, cột `parent_id`). Thư mục gốc hệ thống
 * (rooms, posts, amenities...) luôn có và không xoá được; thư mục tự tạo nằm dưới một thư mục khác, tối đa
 * {@link MAX_FOLDER_DEPTH} cấp. Ảnh lưu theo đường dẫn thư mục (`media_files.folder`) nên URL ảnh phản ánh cây thư mục.
 */
@Injectable()
export class MediaFoldersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Bảo đảm bảy thư mục gốc hệ thống có dòng trong `media_folders` (database mới / nhập từ dump có thể thiếu) */
  private async ensureSystemRoots(): Promise<void> {
    const existing = await this.prisma.media_folders.findMany({
      where: { disk: "public", parent_id: null, name: { in: [...PUBLIC_IMAGE_FOLDERS] } },
      select: { name: true },
    });
    const have = new Set(existing.map((row) => row.name));
    const missing = PUBLIC_IMAGE_FOLDERS.filter((name) => !have.has(name));
    if (missing.length === 0) return;
    const now = new Date();
    await this.prisma.media_folders.createMany({
      data: missing.map((name) => ({
        name,
        label: SYSTEM_FOLDER_LABELS[name],
        sort_order: BigInt(PUBLIC_IMAGE_FOLDERS.indexOf(name) + 1),
        disk: "public",
        created_at: now,
        updated_at: now,
      })),
    });
  }

  /** Đường dẫn đầy đủ của một thư mục: các `name` từ gốc xuống, nối bằng `/` */
  private async pathOf(row: media_folders): Promise<string> {
    const names = [row.name];
    let parentId = row.parent_id;
    // Cây tối đa MAX_FOLDER_DEPTH cấp; giới hạn vòng lặp để dữ liệu hỏng (vòng cha - con) không treo máy chủ
    for (let i = 0; parentId !== null && i < MAX_FOLDER_DEPTH + 2; i++) {
      const parent: media_folders | null = await this.prisma.media_folders.findUnique({
        where: { id: parentId },
      });
      if (!parent) break;
      names.unshift(parent.name);
      parentId = parent.parent_id;
    }
    return names.join("/");
  }

  /** Cây thư mục phẳng, cha đứng trước con, kèm số ảnh (trực tiếp, trong thùng rác, cả nhánh) */
  async list(): Promise<MediaFolderDto[]> {
    await this.ensureSystemRoots();
    const rows = await this.prisma.media_folders.findMany({
      where: { disk: "public" },
      orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    });
    const [live, trash] = await Promise.all([
      this.prisma.media_files.groupBy({
        by: ["folder"],
        where: { disk: "public", deleted_at: null },
        _count: { _all: true },
      }),
      this.prisma.media_files.groupBy({
        by: ["folder"],
        where: { disk: "public", deleted_at: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const liveBy = new Map(live.map((row) => [row.folder ?? "", row._count._all]));
    const trashBy = new Map(trash.map((row) => [row.folder ?? "", row._count._all]));

    const children = new Map<string, media_folders[]>();
    for (const row of rows) {
      const key = row.parent_id === null ? "root" : String(row.parent_id);
      children.set(key, [...(children.get(key) ?? []), row]);
    }

    const result: MediaFolderDto[] = [];
    const walk = (parentKey: string, parentPath: string, depth: number): number => {
      let subtree = 0;
      for (const row of children.get(parentKey) ?? []) {
        const path = parentPath ? `${parentPath}/${row.name}` : row.name;
        const index = result.length;
        const own = liveBy.get(path) ?? 0;
        result.push({
          id: Number(row.id),
          name: row.name,
          path,
          label:
            row.label ??
            SYSTEM_FOLDER_LABELS[row.name as keyof typeof SYSTEM_FOLDER_LABELS] ??
            row.name,
          parentId: row.parent_id === null ? null : Number(row.parent_id),
          depth,
          system: isSystemRoot(row),
          imageCount: own,
          trashCount: trashBy.get(path) ?? 0,
          totalCount: own,
          childCount: children.get(String(row.id))?.length ?? 0,
          createdAt: row.created_at?.toISOString() ?? null,
        });
        const below = walk(String(row.id), path, depth + 1);
        result[index].totalCount = own + below;
        subtree += own + below;
      }
      return subtree;
    };
    walk("root", "", 1);
    return result;
  }

  /**
   * Tạo thư mục (gốc hoặc con của `parentId`). Đoạn đường dẫn lấy từ tên: bỏ dấu, chữ thường, gạch ngang
   * ("Phòng Deluxe" → `phong-deluxe`) để URL ảnh gọn và có nghĩa; tên hiển thị giữ nguyên có dấu.
   */
  async create(
    input: { name: string; parentId: number | null },
    createdBy: string,
  ): Promise<MediaFolderDto> {
    await this.ensureSystemRoots();
    const label = input.name.trim().replace(/\s+/g, " ");
    if (!label) throw apiError(400, "folder_name_required", "Vui lòng nhập tên thư mục.");
    if (label.length > 60)
      throw apiError(400, "folder_name_too_long", "Tên thư mục tối đa 60 ký tự.");
    const segment = slugify(label, MAX_FOLDER_SEGMENT);
    if (!segment) {
      throw apiError(
        400,
        "folder_name_invalid",
        "Tên thư mục cần có ít nhất một chữ cái hoặc chữ số.",
      );
    }
    if ((RESERVED_FOLDER_SEGMENTS as readonly string[]).includes(segment)) {
      throw apiError(
        400,
        "folder_name_reserved",
        `Tên "${label}" dành riêng cho hệ thống, hãy chọn tên khác.`,
      );
    }

    let parentPath = "";
    if (input.parentId !== null) {
      const parent = await this.prisma.media_folders.findFirst({
        where: { id: BigInt(input.parentId), disk: "public" },
      });
      if (!parent) throw apiError(404, "folder_not_found", "Không tìm thấy thư mục cha.");
      parentPath = await this.pathOf(parent);
      if (parentPath.split("/").length >= MAX_FOLDER_DEPTH) {
        throw apiError(400, "folder_too_deep", `Thư mục chỉ lồng tối đa ${MAX_FOLDER_DEPTH} cấp.`);
      }
    }
    const path = parentPath ? `${parentPath}/${segment}` : segment;
    if (path.length > MAX_FOLDER_PATH) {
      throw apiError(
        400,
        "folder_path_too_long",
        "Đường dẫn thư mục quá dài, hãy đặt tên ngắn hơn.",
      );
    }
    const parentId = input.parentId === null ? null : BigInt(input.parentId);
    const duplicate = await this.prisma.media_folders.findFirst({
      where: { disk: "public", parent_id: parentId, name: segment },
    });
    if (duplicate) {
      throw apiError(
        409,
        "folder_exists",
        `Đã có thư mục "${duplicate.label ?? duplicate.name}" ở vị trí này (đường dẫn /${path}).`,
      );
    }

    const siblings = await this.prisma.media_folders.aggregate({
      where: { disk: "public", parent_id: parentId },
      _max: { sort_order: true },
    });
    const now = new Date();
    const row = await this.prisma.media_folders.create({
      data: {
        name: segment,
        label,
        parent_id: parentId,
        disk: "public",
        sort_order: (siblings._max.sort_order ?? 0n) + 1n,
        created_by: createdBy,
        created_at: now,
        updated_at: now,
      },
    });
    return {
      id: Number(row.id),
      name: row.name,
      path,
      label,
      parentId: input.parentId,
      depth: path.split("/").length,
      system: false,
      imageCount: 0,
      trashCount: 0,
      totalCount: 0,
      childCount: 0,
      createdAt: row.created_at?.toISOString() ?? null,
    };
  }

  /**
   * Bảo đảm có chuỗi thư mục con `names` (cha → con → cháu) dưới `parentId` (hoặc dưới gốc): thư mục nào chưa có
   * thì tạo, có rồi thì dùng lại (so theo đường dẫn không dấu nên "Phòng Deluxe" và "phong deluxe" là một). Dùng khi
   * tải cả thư mục từ máy lên để giữ nguyên cấu trúc. Trả thư mục cuối chuỗi và số thư mục mới tạo.
   */
  async ensureChain(
    input: { parentId: number | null; names: string[] },
    createdBy: string,
  ): Promise<{ id: number; path: string; created: number }> {
    let parentId = input.parentId;
    let created = 0;
    let path = "";
    if (parentId !== null) {
      const parent = await this.prisma.media_folders.findFirst({
        where: { id: BigInt(parentId), disk: "public" },
      });
      if (!parent) throw apiError(404, "folder_not_found", "Không tìm thấy thư mục cha.");
      path = await this.pathOf(parent);
    }
    for (const name of input.names) {
      const segment = slugify(name.trim(), MAX_FOLDER_SEGMENT);
      const existing = segment
        ? await this.prisma.media_folders.findFirst({
            where: {
              disk: "public",
              parent_id: parentId === null ? null : BigInt(parentId),
              name: segment,
            },
          })
        : null;
      if (existing) {
        parentId = Number(existing.id);
        path = path ? `${path}/${existing.name}` : existing.name;
        continue;
      }
      const made = await this.create({ name, parentId }, createdBy);
      created++;
      parentId = made.id;
      path = made.path;
    }
    if (parentId === null) throw apiError(400, "folder_name_required", "Thiếu tên thư mục.");
    return { id: parentId, path, created };
  }

  /**
   * Tìm (từng đoạn từ gốc xuống) dòng thư mục cho một đường dẫn và trả `id`; thư mục gốc hệ thống thiếu dòng thì
   * tạo. Báo 400 nếu đường dẫn sai dạng hoặc không có thư mục đó. Dùng khi tải ảnh lên.
   */
  async resolve(path: string): Promise<number> {
    if (!FOLDER_PATH.test(path)) throw apiError(400, "folder_invalid", "Thư mục ảnh không hợp lệ.");
    await this.ensureSystemRoots();
    let parentId: bigint | null = null;
    for (const name of path.split("/")) {
      const row: media_folders | null = await this.prisma.media_folders.findFirst({
        where: { disk: "public", parent_id: parentId, name },
      });
      if (!row) throw apiError(400, "folder_not_found", "Thư mục ảnh không tồn tại.");
      parentId = row.id;
    }
    return Number(parentId);
  }

  private async removeOne(id: number): Promise<void> {
    const row = await this.prisma.media_folders.findFirst({
      where: { id: BigInt(id), disk: "public" },
    });
    if (!row) throw apiError(404, "folder_not_found", "Không tìm thấy thư mục.");
    if (isSystemRoot(row)) {
      throw apiError(409, "folder_system", "Thư mục hệ thống có sẵn, không xoá được.");
    }
    const childCount = await this.prisma.media_folders.count({ where: { parent_id: row.id } });
    if (childCount > 0) {
      throw apiError(
        409,
        "folder_has_children",
        `Thư mục còn ${childCount} thư mục con. Hãy xoá thư mục con trước.`,
      );
    }
    const path = await this.pathOf(row);
    const [total, inTrash] = await Promise.all([
      this.prisma.media_files.count({
        where: { disk: "public", OR: [{ folder: path }, { media_folder_id: row.id }] },
      }),
      this.prisma.media_files.count({
        where: {
          disk: "public",
          deleted_at: { not: null },
          OR: [{ folder: path }, { media_folder_id: row.id }],
        },
      }),
    ]);
    if (total > 0) {
      throw apiError(
        409,
        "folder_not_empty",
        inTrash > 0
          ? `Thư mục còn ${total} ảnh (${inTrash} trong thùng rác). Chuyển ảnh đi hoặc xoá vĩnh viễn trước.`
          : `Thư mục còn ${total} ảnh. Chuyển hoặc xoá ảnh trước.`,
      );
    }
    await this.prisma.media_folders.delete({ where: { id: row.id } });
    // Dọn thư mục rỗng (năm / tháng) trên máy chủ ảnh; tệp lạ còn sót thì giữ nguyên
    const root = resolve(storageDirsOf(this.config).public);
    const dir = resolve(root, path);
    if (FOLDER_PATH.test(path) && dir.startsWith(root + sep)) await pruneEmpty(dir);
  }

  /** Xoá một thư mục (chỉ khi rỗng và không còn thư mục con) */
  async remove(id: number): Promise<void> {
    await this.removeOne(id);
  }

  /**
   * Xoá nhiều thư mục, mỗi thư mục theo đúng luật của {@link remove}. Thư mục sâu nhất xử lý trước nên chọn cả
   * cha lẫn con thì con xoá trước rồi cha mới xoá được. Thư mục không xoá được bị bỏ qua kèm lý do.
   */
  async removeMany(ids: number[]): Promise<FolderBulkResult> {
    const unique = [...new Set(ids)];
    const rows = await this.prisma.media_folders.findMany({
      where: { id: { in: unique.map(BigInt) }, disk: "public" },
    });
    const known = new Map<number, media_folders>(rows.map((row) => [Number(row.id), row]));
    const depths = new Map<number, number>();
    for (const row of rows) {
      depths.set(Number(row.id), (await this.pathOf(row)).split("/").length);
    }
    const ordered = [...unique].sort((a, b) => (depths.get(b) ?? 0) - (depths.get(a) ?? 0));

    const result: FolderBulkResult = { deleted: [], skipped: [] };
    for (const id of ordered) {
      if (!known.has(id)) {
        result.skipped.push({ id, code: "folder_not_found", message: "Không tìm thấy thư mục." });
        continue;
      }
      try {
        await this.removeOne(id);
        result.deleted.push(id);
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        const body = error.getResponse() as { code?: string; message?: string };
        result.skipped.push({
          id,
          code: body.code ?? "folder_delete_failed",
          message: body.message ?? "Không xoá được thư mục.",
        });
      }
    }
    return result;
  }
}
