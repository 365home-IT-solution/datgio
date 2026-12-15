import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { memoryStorage } from "multer";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  BULK_DELETE_MAX,
  MAX_IMAGE_BYTES,
  MEDIA_FILTERS,
  FOLDER_PATH,
  TRASH_EMPTY_MAX,
  VARIANT_BATCH_MAX,
  VARIANT_KEYS,
} from "./media.constants.js";
import type { Response } from "express";
import { MediaCleanupService } from "./media-cleanup.service.js";
import { MediaFoldersService } from "./media-folders.service.js";
import { MediaService } from "./media.service.js";
import { MediaVariantsService } from "./media-variants.service.js";
import { CCCD_PATH, PrivateFilesService } from "./private-files.service.js";

const uploadBody = z.object({
  folder: z.string().regex(FOLDER_PATH, "Thư mục ảnh không hợp lệ."),
});

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((value) => value || null)
    .nullable();

const metaBody = z.object({
  altText: text(255).optional(),
  title: text(255).optional(),
  caption: text(1000).optional(),
});

const mediaId = z.coerce.number().int().positive();

const privateQuery = z.object({
  path: z.string().regex(CCCD_PATH, "Đường dẫn tệp không hợp lệ."),
});

const bulkDeleteBody = z.object({
  ids: z
    .array(mediaId)
    .min(1, "Chọn ít nhất một ảnh.")
    .max(BULK_DELETE_MAX, `Mỗi lần xoá tối đa ${BULK_DELETE_MAX} ảnh.`),
});

const folderCreateBody = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên thư mục.")
    .max(60, "Tên thư mục tối đa 60 ký tự."),
  parentId: z.number().int().positive().nullable().default(null),
});
const folderEnsureBody = z.object({
  parentId: z.number().int().positive().nullable().default(null),
  names: z
    .array(z.string().trim().min(1).max(60))
    .min(1, "Thiếu tên thư mục.")
    .max(6, "Thư mục chỉ lồng tối đa 6 cấp."),
});
const folderBulkBody = z.object({
  ids: z
    .array(mediaId)
    .min(1, "Chọn ít nhất một thư mục.")
    .max(BULK_DELETE_MAX, `Mỗi lần xoá tối đa ${BULK_DELETE_MAX} thư mục.`),
});

const variantsBody = z.object({
  ids: z
    .array(mediaId)
    .min(1, "Chọn ít nhất một ảnh.")
    .max(VARIANT_BATCH_MAX, `Mỗi lần tạo kích thước tối đa ${VARIANT_BATCH_MAX} ảnh.`),
  sizes: z.array(z.enum(VARIANT_KEYS)).default([]),
  force: z.boolean().default(false),
});

const detachBody = z.object({
  keys: z.array(z.string().trim().min(3).max(80)).min(1, "Chọn ít nhất một nơi.").max(100),
});

const cleanupBody = z.object({ dryRun: z.boolean().default(true) });

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
  folder: z.string().regex(FOLDER_PATH).optional(),
  /** `1`: chỉ ảnh nằm ngay trong `folder`, không gồm thư mục con (duyệt kiểu Drive) */
  direct: z
    .enum(["1"])
    .optional()
    .transform((value) => value === "1"),
  status: z.enum(MEDIA_FILTERS).default("all"),
});

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

/**
 * Ảnh công khai (phòng, sân thể thao, bài viết, tiện ích, dịch vụ, banner, ảnh đại diện, khác). Hiện chỉ cho admin.
 * Tải nhiều ảnh: client gọi API này từng ảnh một (tối đa 3–4 ảnh cùng lúc).
 */
@ApiTags("media")
@ApiBearerAuth()
@Kinds("admin")
// Chỉ admin gọi, và tải cả thư mục + hỏi trạng thái từng ảnh gửi nhiều request: nới hơn mặc định (các API nặng bên dưới tự đặt lại)
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller("media")
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly privateFiles: PrivateFilesService,
    private readonly cleanup: MediaCleanupService,
    private readonly folders: MediaFoldersService,
    private readonly variants: MediaVariantsService,
  ) {}

  @Get("folders")
  @ApiOperation({
    summary: "Cây thư mục ảnh công khai (cha - con)",
    description:
      "Danh sách phẳng, cha đứng trước con. Mỗi thư mục có `path` (đường dẫn đầy đủ không dấu, dùng trong URL ảnh), `parentId`, số ảnh trực tiếp / trong thùng rác / cả nhánh.",
  })
  listFolders() {
    return this.folders.list();
  }

  @Post("folders")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Tạo thư mục (gốc hoặc con của `parentId`)",
    description:
      "Tên hiển thị tự do, đường dẫn tự sinh không dấu (`Phòng Deluxe` → `phong-deluxe`). Tối đa 6 cấp. 409 `folder_exists` nếu trùng tên ở cùng vị trí.",
  })
  createFolder(
    @Body(new ZodBody(folderCreateBody)) body: z.infer<typeof folderCreateBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.folders.create(body, user.id);
  }

  @Post("folders/ensure")
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({
    summary: "Bảo đảm có chuỗi thư mục con (dùng khi tải cả thư mục lên)",
    description:
      "`names` là chuỗi cha → con → cháu dưới `parentId`. Thư mục chưa có thì tạo, có rồi thì dùng lại. Trả `id`, `path` của thư mục cuối và số thư mục mới tạo (`created`).",
  })
  ensureFolders(
    @Body(new ZodBody(folderEnsureBody)) body: z.infer<typeof folderEnsureBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.folders.ensureChain(body, user.id);
  }

  @Post("folders/bulk-delete")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Xoá nhiều thư mục",
    description:
      "Chỉ xoá thư mục rỗng, không còn thư mục con và không phải thư mục hệ thống; cái nào không xoá được bị bỏ qua kèm lý do. Chọn cả cha lẫn con thì con xoá trước. Trả `deleted` (mã đã xoá) và `skipped`.",
  })
  bulkDeleteFolders(@Body(new ZodBody(folderBulkBody)) body: z.infer<typeof folderBulkBody>) {
    return this.folders.removeMany(body.ids);
  }

  @Delete("folders/:id")
  @HttpCode(204)
  @ApiOperation({ summary: "Xoá một thư mục rỗng" })
  async deleteFolder(@Param("id", new ZodBody(mediaId)) id: number) {
    await this.folders.remove(id);
  }

  @Post("images")
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiOperation({
    summary: "API 1: tải một ảnh công khai (bất đồng bộ)",
    description:
      "Kiểm tra file, lưu tạm, đẩy job xử lý (WebP 1200 / 768 / 400px) rồi trả ngay `status: processing` kèm `jobId`. Hỏi tiến trình bằng `GET /media/:id`.",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file", "folder"],
      properties: {
        file: { type: "string", format: "binary" },
        folder: { type: "string", example: "rooms/phong-deluxe" },
      },
    } as BodySchema,
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      // +1 byte để service báo lỗi tiếng Việt thay vì lỗi mặc định của multer khi vượt giới hạn
      limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 1, fields: 5 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodBody(uploadBody)) body: z.infer<typeof uploadBody>,
    @CurrentUser() user: AuthUser,
  ) {
    const folderId = await this.folders.resolve(body.folder);
    return this.media.uploadImage(file, body.folder, user.id, folderId);
  }

  @Post("cccd")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Tải ảnh CCCD khách (riêng tư, không có URL công khai)",
    description: "Trả `path` để gắn vào đơn đặt phòng. Chỉ nhận JPG, PNG, WebP tối đa 8 MB.",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    } as BodySchema,
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1, fields: 2 },
    }),
  )
  uploadCccd(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.privateFiles.saveCccd(file);
  }

  @Post("invoice")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Tải tệp hoá đơn VAT đã xuất (riêng tư): PDF, XML hoặc ảnh, tối đa 10 MB",
    description: "Trả `path` để gắn khi xuất hoá đơn.",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    } as BodySchema,
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 + 1, files: 1, fields: 2 },
    }),
  )
  uploadInvoice(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.privateFiles.saveInvoice(file);
  }

  @Kinds("admin", "partner")
  @Get("private")
  @ApiOperation({ summary: "Xem ảnh riêng tư (CCCD) theo đường dẫn, chỉ admin" })
  async privateFile(
    @Query(new ZodBody(privateQuery)) query: z.infer<typeof privateQuery>,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Chủ sân (đối tác) chỉ xem được biên lai chuyển khoản của đơn thuộc sân của mình (xem trong phạm vi sân đã giới hạn)
    if (user.kind === "partner") await this.privateFiles.assertPartnerProof(query.path, user);
    const { buffer, mime } = await this.privateFiles.read(query.path);
    res.set({ "Content-Type": mime, "Cache-Control": "private, no-store" });
    return new StreamableFile(buffer);
  }

  @Get()
  @ApiOperation({
    summary: "Danh sách thư viện ảnh công khai",
    description:
      "Lọc theo trạng thái và thư mục, tìm theo tên / alt / title, phân trang. Trả kèm `stats` (số ảnh theo từng nhóm trạng thái).",
  })
  @ApiQuery({ name: "status", required: false, enum: [...MEDIA_FILTERS] })
  @ApiQuery({ name: "folder", required: false })
  @ApiQuery({ name: "q", required: false })
  @ApiQuery({ name: "page", required: false })
  @ApiQuery({ name: "limit", required: false })
  list(@Query(new ZodBody(listQuery)) query: z.infer<typeof listQuery>) {
    return this.media.list(query);
  }

  @Get(":id/usage")
  @ApiOperation({ summary: "Nơi ảnh đang được dùng (phòng, bài viết, ảnh chia sẻ SEO)" })
  usage(@Param("id", new ZodBody(mediaId)) id: number) {
    return this.media.usage(id);
  }

  @Post("variants")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Tạo kích thước ảnh theo thiết bị (desktop, tablet, mobile)",
    description: `Từ file gốc (giữ nguyên) tạo bản WebP rộng 1920 / 1024 / 640 px cạnh file gốc; ảnh gốc nhỏ hơn cỡ đích thì dùng luôn file gốc. \`sizes\` rỗng = cả ba cỡ; cỡ đã có được bỏ qua trừ khi \`force: true\`. Tối đa ${VARIANT_BATCH_MAX} ảnh mỗi lần.`,
  })
  createVariants(@Body(new ZodBody(variantsBody)) body: z.infer<typeof variantsBody>) {
    return this.variants.generate(body.ids, body.sizes, body.force);
  }

  @Post(":id/detach")
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: "Gỡ ảnh khỏi các nơi đang dùng",
    description:
      "Nhận các khoá `key` từ `GET /media/:id/usage`. Gỡ liên kết (không xoá ảnh); ảnh bìa phòng / ảnh đại diện bài chuyển sang ảnh gắn kế tiếp.",
  })
  detach(
    @Param("id", new ZodBody(mediaId)) id: number,
    @Body(new ZodBody(detachBody)) body: z.infer<typeof detachBody>,
  ) {
    return this.media.detach(id, body.keys);
  }

  @Post("bulk-delete")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Xoá nhiều ảnh chưa dùng",
    description:
      "Mỗi ảnh theo đúng luật của `DELETE /media/:id`. Ảnh đang dùng, đang xử lý hoặc không còn bị bỏ qua (kèm lý do), các ảnh còn lại vẫn xoá. Trả `deleted` (mã đã xoá) và `skipped` (mã, `code`, `message`).",
  })
  bulkDelete(@Body(new ZodBody(bulkDeleteBody)) body: z.infer<typeof bulkDeleteBody>) {
    return this.media.removeMany(body.ids);
  }

  @Post("bulk-restore")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Khôi phục nhiều ảnh từ thùng rác",
    description:
      "Ảnh đã bị dọn file khỏi máy chủ (xoá bằng bản cũ) bị bỏ qua với `media_files_missing`. Trả `deleted` (mã đã khôi phục) và `skipped`.",
  })
  bulkRestore(@Body(new ZodBody(bulkDeleteBody)) body: z.infer<typeof bulkDeleteBody>) {
    return this.media.restoreMany(body.ids);
  }

  @Post("bulk-purge")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Xoá vĩnh viễn nhiều ảnh trong thùng rác",
    description:
      "Dọn file trên máy chủ và xoá hẳn dòng khỏi database, không hoàn tác được. Chỉ nhận ảnh đang nằm trong thùng rác.",
  })
  bulkPurge(@Body(new ZodBody(bulkDeleteBody)) body: z.infer<typeof bulkDeleteBody>) {
    return this.media.purgeMany(body.ids);
  }

  @Post("trash/empty")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: "Dọn sạch thùng rác",
    description: `Xoá vĩnh viễn mọi ảnh công khai trong thùng rác (tối đa ${TRASH_EMPTY_MAX} ảnh mỗi lần; còn thì gọi lại).`,
  })
  emptyTrash() {
    return this.media.emptyTrash();
  }

  @Post("cleanup")
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: "Chạy dọn rác ảnh ngay (giống job 03:00 mỗi đêm)",
    description:
      "`dryRun: true` chỉ đếm những gì sẽ dọn, không đổi gì. Trả `stuck`, `orphans`, `purged`, `tmpFiles`.",
  })
  runCleanup(@Body(new ZodBody(cleanupBody)) body: z.infer<typeof cleanupBody>) {
    return this.cleanup.run(new Date(), body.dryRun);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({
    summary: "Xoá ảnh chưa dùng",
    description:
      "Chuyển vào thùng rác (xoá mềm, giữ file, khôi phục được). 409 `media_in_use` khi ảnh đang được dùng, `media_processing` khi worker đang xử lý.",
  })
  async remove(@Param("id", new ZodBody(mediaId)) id: number) {
    await this.media.remove(id);
  }

  @Get(":id")
  @ApiOperation({ summary: "API 2: trạng thái xử lý và URL 3 cỡ của ảnh" })
  get(@Param("id", new ZodBody(mediaId)) id: number) {
    return this.media.get(id);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Cập nhật alt / title / caption (SEO ảnh)" })
  updateMeta(
    @Param("id", new ZodBody(mediaId)) id: number,
    @Body(new ZodBody(metaBody)) body: z.infer<typeof metaBody>,
  ) {
    return this.media.updateMeta(id, body);
  }
}
