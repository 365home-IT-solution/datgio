import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { CourtCatalogService } from "./court-catalog.service.js";
import { amenityBody, categoryBody, courtBody, courtQuery, serviceBody } from "./courts.schemas.js";
import { CourtsService } from "./courts.service.js";
import { priceLogQuery, PriceLogsService } from "./price-logs.service.js";
import {
  PriceTemplatesService,
  templateApplyBody,
  templateBody,
  templateQuery,
} from "./price-templates.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/**
 * API quản trị sân thể thao (chỉ tài khoản admin): danh mục môn thể thao, tiện ích, dịch vụ, sân.
 * Thêm bằng POST (đủ trường), sửa bằng PATCH (gửi trường cần đổi). Danh mục, tiện ích, dịch vụ chưa có xoá:
 * ẩn bằng `isActive`. Sân xoá mềm bằng DELETE.
 */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin")
export class CourtsAdminController {
  constructor(
    private readonly catalog: CourtCatalogService,
    private readonly courts: CourtsService,
    private readonly templates: PriceTemplatesService,
    private readonly priceLogs: PriceLogsService,
  ) {}

  @Kinds("admin", "partner")
  @Get("court-time-slots")
  @ApiOperation({
    summary:
      "Khung giờ dùng chung (hệ thống và của đối tác) để chọn khi điều chỉnh giá theo khung giờ",
  })
  timeSlots() {
    return this.courts.timeSlots();
  }

  @Kinds("admin", "partner")
  @Get("partners")
  @ApiOperation({ summary: "Đối tác cho ô chọn đối tác (đã xác nhận hoặc đang sở hữu sân)" })
  partners() {
    return this.courts.partners();
  }

  /* ---------- Danh mục môn thể thao ---------- */

  @Get("sport-categories")
  @ApiOperation({ summary: "Danh sách danh mục môn thể thao (kèm số sân)" })
  categories() {
    return this.catalog.categories();
  }

  @Post("sport-categories")
  @ApiBody(doc(categoryBody))
  createCategory(@Body(new ZodBody(categoryBody)) body: z.infer<typeof categoryBody>) {
    return this.catalog.createCategory(body);
  }

  @Patch("sport-categories/:id")
  @ApiBody(doc(categoryBody.partial()))
  updateCategory(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(categoryBody.partial())) body: Partial<z.infer<typeof categoryBody>>,
  ) {
    return this.catalog.updateCategory(id, body);
  }

  /* ---------- Tiện ích ---------- */

  @Get("court-amenities")
  @ApiOperation({ summary: "Danh sách tiện ích của sân (kèm số sân)" })
  amenities() {
    return this.catalog.amenities();
  }

  @Post("court-amenities")
  @ApiBody(doc(amenityBody))
  createAmenity(@Body(new ZodBody(amenityBody)) body: z.infer<typeof amenityBody>) {
    return this.catalog.createAmenity(body);
  }

  @Patch("court-amenities/:id")
  @ApiBody(doc(amenityBody.partial()))
  updateAmenity(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(amenityBody.partial())) body: Partial<z.infer<typeof amenityBody>>,
  ) {
    return this.catalog.updateAmenity(id, body);
  }

  /* ---------- Dịch vụ ---------- */

  @Get("court-services")
  @ApiOperation({ summary: "Danh sách dịch vụ đi kèm sân (kèm số sân)" })
  services() {
    return this.catalog.services();
  }

  @Post("court-services")
  @ApiBody(doc(serviceBody))
  createService(@Body(new ZodBody(serviceBody)) body: z.infer<typeof serviceBody>) {
    return this.catalog.createService(body);
  }

  @Patch("court-services/:id")
  @ApiBody(doc(serviceBody.partial()))
  updateService(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(serviceBody.partial())) body: Partial<z.infer<typeof serviceBody>>,
  ) {
    return this.catalog.updateService(id, body);
  }

  /* ---------- Sân ---------- */

  @Kinds("admin", "partner")
  @Get("courts")
  @ApiOperation({
    summary: "Danh sách sân: tìm theo tên, lọc danh mục / chi nhánh / trạng thái, phân trang",
  })
  courtList(@Query(new ZodBody(courtQuery)) query: z.infer<typeof courtQuery>) {
    return this.courts.list(query);
  }

  @Kinds("admin", "partner")
  @Get("courts/:id")
  court(@Param("id", new ZodBody(zId)) id: number) {
    return this.courts.get(id);
  }

  @Post("courts")
  @ApiBody(doc(courtBody))
  createCourt(@Body(new ZodBody(courtBody)) body: z.infer<typeof courtBody>) {
    return this.courts.create(body);
  }

  @Patch("courts/:id")
  @ApiBody(doc(courtBody.partial()))
  updateCourt(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(courtBody.partial())) body: Partial<z.infer<typeof courtBody>>,
  ) {
    return this.courts.update(id, body, { userId: user.id, source: "manual" });
  }

  /* ---------- Mẫu giá và nhật ký đổi giá ---------- */

  @Get("court-price-templates")
  @ApiOperation({ summary: "Mẫu giá (hệ thống và của đối tác), lọc theo phạm vi, trạng thái, tên" })
  templateList(@Query(new ZodBody(templateQuery)) query: z.infer<typeof templateQuery>) {
    return this.templates.list(query);
  }

  @Post("court-price-templates")
  @ApiBody(doc(templateBody))
  templateCreate(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(templateBody)) body: z.infer<typeof templateBody>,
  ) {
    return this.templates.create(user, body);
  }

  @Get("court-price-templates/:id")
  templateGet(@Param("id", new ZodBody(zId)) id: number) {
    return this.templates.get(id);
  }

  @Patch("court-price-templates/:id")
  @ApiBody(doc(templateBody))
  templateUpdate(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(templateBody)) body: z.infer<typeof templateBody>,
  ) {
    return this.templates.update(id, body);
  }

  @Delete("court-price-templates/:id")
  @ApiOperation({ summary: "Xoá mẫu giá; sân đã áp không bị ảnh hưởng" })
  templateRemove(@Param("id", new ZodBody(zId)) id: number) {
    return this.templates.remove(id);
  }

  @Post("court-price-templates/:id/duplicate")
  @ApiOperation({ summary: 'Nhân bản mẫu giá (thêm "(copy)", mặc định tắt)' })
  templateDuplicate(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.templates.duplicate(user, id);
  }

  @Post("court-price-templates/:id/apply")
  @ApiBody(doc(templateApplyBody))
  @ApiOperation({
    summary: "Áp mẫu vào bảng giá của các sân (thay thế hoặc gộp)",
    description:
      "Áp cho bảng giá chung và bảng giá riêng của các sân chơi. Có sân không áp được thì không sân nào bị đổi.",
  })
  templateApply(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(templateApplyBody)) body: z.infer<typeof templateApplyBody>,
  ) {
    return this.templates.apply(user, id, body);
  }

  @Get("court-price-logs")
  @ApiOperation({ summary: "Nhật ký đổi giá: sửa tay, áp mẫu giá, đổi bảng giá nâng cao" })
  priceLogList(@Query(new ZodBody(priceLogQuery)) query: z.infer<typeof priceLogQuery>) {
    return this.priceLogs.list(query);
  }

  @Delete("courts/:id")
  @ApiOperation({ summary: "Xoá mềm sân (ẩn và gỡ ảnh khỏi sân)" })
  removeCourt(@Param("id", new ZodBody(zId)) id: number) {
    return this.courts.remove(id);
  }
}

/** API công khai cho website khách (không cần đăng nhập): chỉ đọc dữ liệu đang hiển thị */
@ApiTags("public")
@Public()
@Controller("sport-categories")
export class CourtsPublicController {
  constructor(
    private readonly catalog: CourtCatalogService,
    private readonly courts: CourtsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Danh mục môn thể thao đang bật (tên, slug, ảnh)" })
  list() {
    return this.catalog.publicCategories();
  }

  @Get(":slug")
  @ApiOperation({ summary: "Một danh mục đang bật kèm các sân đang hiển thị của danh mục" })
  async detail(@Param("slug") slug: string) {
    const category = await this.catalog.publicCategory(slug);
    return { ...category, courts: await this.courts.publicByCategory(category.id) };
  }
}
