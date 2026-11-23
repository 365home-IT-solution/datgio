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
import { MAX_IMAGE_BYTES, MEDIA_FILTERS, PUBLIC_IMAGE_FOLDERS } from "./media.constants.js";
import type { Response } from "express";
import { MediaService } from "./media.service.js";
import { CCCD_PATH, PrivateFilesService } from "./private-files.service.js";

const uploadBody = z.object({
  folder: z.enum(PUBLIC_IMAGE_FOLDERS, "Thư mục ảnh không hợp lệ."),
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

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
  folder: z.enum(PUBLIC_IMAGE_FOLDERS).optional(),
  status: z.enum(MEDIA_FILTERS).default("all"),
});

const privateQuery = z.object({ path: z.string().regex(CCCD_PATH, "Đường dẫn tệp không hợp lệ.") });

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

/**
 * Ảnh công khai (phòng, bài viết, tiện ích, dịch vụ, banner, ảnh đại diện, khác). Hiện chỉ cho admin.
 * Tải nhiều ảnh: client gọi API này từng ảnh một (tối đa 3–4 ảnh cùng lúc).
 */
@ApiTags("media")
@ApiBearerAuth()
@Kinds("admin")
@Controller("media")
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly privateFiles: PrivateFilesService,
  ) {}

  @Post("images")
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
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
        folder: { type: "string", enum: [...PUBLIC_IMAGE_FOLDERS] },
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
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodBody(uploadBody)) body: z.infer<typeof uploadBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.media.uploadImage(file, body.folder, user.id);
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

  @Get("private")
  @ApiOperation({ summary: "Xem ảnh riêng tư (CCCD) theo đường dẫn, chỉ admin" })
  async privateFile(
    @Query(new ZodBody(privateQuery)) query: z.infer<typeof privateQuery>,
    @Res({ passthrough: true }) res: Response,
  ) {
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
  @ApiQuery({ name: "folder", required: false, enum: [...PUBLIC_IMAGE_FOLDERS] })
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

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({
    summary: "Xoá ảnh chưa dùng",
    description:
      "Dọn file trên disk và đánh dấu đã xoá. 409 `media_in_use` khi ảnh đang được dùng, `media_processing` khi worker đang xử lý.",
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
