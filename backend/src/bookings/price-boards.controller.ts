import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  boardFromTemplateBody,
  boardListQuery,
  boardPresetUseBody,
  boardPreviewBody,
  boardSpecBody,
} from "./price-boards.schemas.js";
import { PriceBoardsService } from "./price-boards.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const presetCode = z.enum(["weekend", "holiday", "low_hours", "opening"]);

/**
 * Bảng giá nâng cao (chỉ admin), theo Price Board giai đoạn 2 của 365sport: điều chỉnh giá theo khoảng ngày, thứ và độ ưu
 * tiên cho sân chơi, chi nhánh hoặc đối tác. Bảng thắng của từng ngày được chọn khi báo giá (không cộng dồn).
 */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/court-price-boards")
export class PriceBoardsAdminController {
  constructor(private readonly boards: PriceBoardsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách bảng giá nâng cao (độ ưu tiên cao trước)" })
  list(@Query(new ZodBody(boardListQuery)) query: z.infer<typeof boardListQuery>) {
    return this.boards.list(query);
  }

  @Get("presets")
  @ApiOperation({ summary: "Mẫu có sẵn: Cuối tuần, Lễ Tết, Giờ thấp điểm, Khai trương" })
  presets() {
    return this.boards.presets();
  }

  @Post("preview")
  @ApiBody(doc(boardPreviewBody))
  @ApiOperation({
    summary:
      "Xem trước (không lưu): sân chơi bị ảnh hưởng, giá trước và sau, trạng thái và bảng bị trùng",
    description:
      "Trạng thái từng sân chơi: applied, waiting, overridden (bị bảng khác thắng), off, unmatched (chưa có bảng giá).",
  })
  preview(@Body(new ZodBody(boardPreviewBody)) body: z.infer<typeof boardPreviewBody>) {
    return this.boards.preview(body.spec, body.boardId);
  }

  @Kinds("admin")
  @Post("from-template/:templateId")
  @ApiBody(doc(boardFromTemplateBody))
  @ApiOperation({
    summary:
      "Tạo bảng giá từ mẫu giá: bảng mang bộ giá riêng của mẫu, có hiệu lực theo ngày và thứ",
    description:
      "Như create-board của 365sport. Giá các khung giờ có trong mẫu thay giá sân chơi khi bảng thắng; hết hạn hoặc tắt thì giá về như cũ.",
  })
  fromTemplate(
    @CurrentUser() user: AuthUser,
    @Param("templateId", new ZodBody(zId)) templateId: number,
    @Body(new ZodBody(boardFromTemplateBody)) body: z.infer<typeof boardFromTemplateBody>,
  ) {
    return this.boards.createFromTemplate(user, templateId, body);
  }

  @Kinds("admin")
  @Post("presets/:code/use")
  @ApiBody(doc(boardPresetUseBody))
  @ApiOperation({
    summary: "Dùng mẫu có sẵn: sao chép một lần, mặc định tắt",
    description: "Mẫu Lễ Tết và Khai trương bắt buộc chọn ngày bắt đầu và kết thúc.",
  })
  usePreset(
    @CurrentUser() user: AuthUser,
    @Param("code", new ZodBody(presetCode)) code: z.infer<typeof presetCode>,
    @Body(new ZodBody(boardPresetUseBody)) body: z.infer<typeof boardPresetUseBody>,
  ) {
    return this.boards.usePreset(user, code, body);
  }

  @Post()
  @ApiBody(doc(boardSpecBody))
  @ApiOperation({
    summary: "Tạo bảng giá nâng cao",
    description:
      "Bật mà trùng bảng đang bật cùng độ ưu tiên và cùng phạm vi thì bị từ chối (409 `price_board_conflict`).",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(boardSpecBody)) body: z.infer<typeof boardSpecBody>,
  ) {
    return this.boards.create(user, body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một bảng giá nâng cao" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.boards.get(id);
  }

  @Patch(":id")
  @ApiBody(doc(boardSpecBody))
  @ApiOperation({ summary: "Sửa (hoặc bật, tắt) bảng giá; có hiệu lực ngay với đơn mới" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(boardSpecBody)) body: z.infer<typeof boardSpecBody>,
  ) {
    return this.boards.update(user, id, body);
  }

  @Post(":id/duplicate")
  @ApiOperation({ summary: 'Nhân bản bảng giá (thêm "(copy)" vào tên, mặc định tắt)' })
  duplicate(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.boards.duplicate(user, id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá bảng giá; đơn đã đặt giữ giá cũ" })
  remove(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.boards.remove(user, id);
  }
}
