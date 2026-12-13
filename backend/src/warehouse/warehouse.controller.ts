import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { WarehouseCatalogService } from "./warehouse-catalog.service.js";
import { WarehouseDocumentsService } from "./warehouse-documents.service.js";
import { WarehouseItemsService } from "./warehouse-items.service.js";
import {
  documentListQuery,
  handoverBody,
  itemBody,
  itemListQuery,
  nameBody,
  stockCheckBody,
  stockInBody,
  stockOutBody,
} from "./warehouse.schemas.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());

/** Danh mục kho (đơn vị tính, nhóm vật tư), tổng quan và dữ liệu cho ô chọn; chỉ admin */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin")
export class WarehouseCatalogController {
  constructor(
    private readonly catalog: WarehouseCatalogService,
    private readonly documents: WarehouseDocumentsService,
  ) {}

  @Kinds("admin", "partner")
  @Get("warehouse-options")
  @ApiOperation({ summary: "Đơn vị, nhóm, chi nhánh, nhân viên cho các ô chọn của kho" })
  options() {
    return this.catalog.options();
  }

  @Kinds("admin", "partner")
  @Get("warehouse-summary")
  @ApiOperation({ summary: "Số vật tư, số vật tư sắp hết và giá trị tồn kho" })
  summary() {
    return this.documents.summary();
  }

  @Kinds("admin", "partner")
  @Get("warehouse-units")
  @ApiOperation({ summary: "Đơn vị tính kèm số vật tư đang dùng" })
  units() {
    return this.catalog.list("unit");
  }

  @Post("warehouse-units")
  @ApiBody(doc(nameBody))
  @ApiOperation({ summary: "Thêm đơn vị tính" })
  addUnit(@Body(new ZodBody(nameBody)) body: z.infer<typeof nameBody>) {
    return this.catalog.save("unit", null, body.name);
  }

  @Put("warehouse-units/:id")
  @ApiBody(doc(nameBody))
  @ApiOperation({ summary: "Sửa đơn vị tính" })
  editUnit(
    @Param("id", zId) id: number,
    @Body(new ZodBody(nameBody)) body: z.infer<typeof nameBody>,
  ) {
    return this.catalog.save("unit", id, body.name);
  }

  @Delete("warehouse-units/:id")
  @ApiOperation({ summary: "Xoá đơn vị tính (chỉ khi chưa có vật tư dùng)" })
  removeUnit(@Param("id", zId) id: number) {
    return this.catalog.remove("unit", id);
  }

  @Kinds("admin", "partner")
  @Get("warehouse-categories")
  @ApiOperation({ summary: "Nhóm vật tư kèm số vật tư" })
  categories() {
    return this.catalog.list("category");
  }

  @Post("warehouse-categories")
  @ApiBody(doc(nameBody))
  @ApiOperation({ summary: "Thêm nhóm vật tư" })
  addCategory(@Body(new ZodBody(nameBody)) body: z.infer<typeof nameBody>) {
    return this.catalog.save("category", null, body.name);
  }

  @Put("warehouse-categories/:id")
  @ApiBody(doc(nameBody))
  @ApiOperation({ summary: "Sửa nhóm vật tư" })
  editCategory(
    @Param("id", zId) id: number,
    @Body(new ZodBody(nameBody)) body: z.infer<typeof nameBody>,
  ) {
    return this.catalog.save("category", id, body.name);
  }

  @Delete("warehouse-categories/:id")
  @ApiOperation({ summary: "Xoá nhóm vật tư (chỉ khi chưa có vật tư)" })
  removeCategory(@Param("id", zId) id: number) {
    return this.catalog.remove("category", id);
  }
}

/** Vật tư trong kho: danh sách, thêm, sửa, xoá và lịch sử biến động tồn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/warehouse-items")
export class WarehouseItemsController {
  constructor(private readonly items: WarehouseItemsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách vật tư, lọc theo tên, SKU, nhóm, sắp hết" })
  list(@Query(new ZodBody(itemListQuery)) query: z.infer<typeof itemListQuery>) {
    return this.items.list(query);
  }

  @Get("export")
  @ApiOperation({
    summary: "Xuất danh sách vật tư ra Excel theo bộ lọc; trả { filename, xlsx (base64), count }",
  })
  export(@Query(new ZodBody(itemListQuery)) query: z.infer<typeof itemListQuery>) {
    return this.items.exportXlsx(query);
  }

  @Get(":id/qr")
  @ApiOperation({ summary: "Mã QR (PNG base64) của SKU vật tư để in nhãn" })
  qr(@Param("id", zId) id: number) {
    return this.items.qr(id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một vật tư" })
  get(@Param("id", zId) id: number) {
    return this.items.get(id);
  }

  @Get(":id/movements")
  @ApiOperation({ summary: "Lịch sử biến động tồn của vật tư (nhập, xuất, kiểm kê, sửa tay)" })
  movements(@Param("id", zId) id: number) {
    return this.items.movements(id);
  }

  @Post()
  @ApiBody(doc(itemBody))
  @ApiOperation({ summary: "Thêm vật tư" })
  create(
    @Body(new ZodBody(itemBody)) body: z.infer<typeof itemBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.items.save(null, body, user.id);
  }

  @Put(":id")
  @ApiBody(doc(itemBody))
  @ApiOperation({ summary: "Sửa vật tư (sửa tay số tồn được ghi vào nhật ký điều chỉnh)" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(itemBody)) body: z.infer<typeof itemBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.items.save(id, body, user.id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá vật tư chưa có phiếu nào" })
  remove(@Param("id", zId) id: number) {
    return this.items.remove(id);
  }
}

/** Phiếu nhập kho */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/warehouse-stock-ins")
export class WarehouseStockInsController {
  constructor(private readonly documents: WarehouseDocumentsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách phiếu nhập" })
  list(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.listIns(query);
  }

  @Get("export")
  @ApiOperation({
    summary: "Xuất danh sách phiếu nhập ra Excel; trả { filename, xlsx (base64), count }",
  })
  export(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.exportIns(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết phiếu nhập" })
  get(@Param("id", zId) id: number) {
    return this.documents.getIn(id);
  }

  @Post()
  @ApiBody(doc(stockInBody))
  @ApiOperation({ summary: "Lập phiếu nhập, cộng tồn kho" })
  create(
    @Body(new ZodBody(stockInBody)) body: z.infer<typeof stockInBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.documents.createIn(body, user.id);
  }

  @Put(":id")
  @ApiBody(doc(stockInBody))
  @ApiOperation({ summary: "Sửa phiếu nhập, tồn kho điều chỉnh theo" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(stockInBody)) body: z.infer<typeof stockInBody>,
  ) {
    return this.documents.updateIn(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá phiếu nhập, hoàn tác tồn kho (không cho xuống âm)" })
  remove(@Param("id", zId) id: number) {
    return this.documents.removeIn(id);
  }
}

/** Phiếu xuất kho */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/warehouse-stock-outs")
export class WarehouseStockOutsController {
  constructor(private readonly documents: WarehouseDocumentsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách phiếu xuất" })
  list(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.listOuts(query);
  }

  @Get("export")
  @ApiOperation({
    summary: "Xuất danh sách phiếu xuất ra Excel; trả { filename, xlsx (base64), count }",
  })
  export(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.exportOuts(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết phiếu xuất" })
  get(@Param("id", zId) id: number) {
    return this.documents.getOut(id);
  }

  @Post()
  @ApiBody(doc(stockOutBody))
  @ApiOperation({ summary: "Lập phiếu xuất, trừ tồn kho (không xuất quá tồn)" })
  create(
    @Body(new ZodBody(stockOutBody)) body: z.infer<typeof stockOutBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.documents.createOut(body, user.id);
  }

  @Put(":id")
  @ApiBody(doc(stockOutBody))
  @ApiOperation({ summary: "Sửa phiếu xuất, tồn kho điều chỉnh theo" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(stockOutBody)) body: z.infer<typeof stockOutBody>,
  ) {
    return this.documents.updateOut(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá phiếu xuất, trả lại tồn kho" })
  remove(@Param("id", zId) id: number) {
    return this.documents.removeOut(id);
  }
}

/** Phiếu kiểm kê và bàn giao ca */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/warehouse-stock-checks")
export class WarehouseStockChecksController {
  constructor(private readonly documents: WarehouseDocumentsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách phiếu kiểm kê" })
  list(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.listChecks(query);
  }

  @Get("export")
  @ApiOperation({
    summary: "Xuất danh sách phiếu kiểm kê ra Excel; trả { filename, xlsx (base64), count }",
  })
  export(@Query(new ZodBody(documentListQuery)) query: z.infer<typeof documentListQuery>) {
    return this.documents.exportChecks(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết phiếu kiểm kê" })
  get(@Param("id", zId) id: number) {
    return this.documents.getCheck(id);
  }

  @Post()
  @ApiBody(doc(stockCheckBody))
  @ApiOperation({ summary: "Lập phiếu kiểm kê, chỉnh tồn kho về số đếm thực tế" })
  create(
    @Body(new ZodBody(stockCheckBody)) body: z.infer<typeof stockCheckBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.documents.createCheck(body, user.id);
  }

  @Put(":id")
  @ApiBody(doc(stockCheckBody))
  @ApiOperation({ summary: "Sửa phiếu kiểm kê, tồn kho điều chỉnh theo" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(stockCheckBody)) body: z.infer<typeof stockCheckBody>,
  ) {
    return this.documents.updateCheck(id, body);
  }

  @Post(":id/handover")
  @ApiBody(doc(handoverBody))
  @ApiOperation({ summary: "Xác nhận bàn giao ca: đếm lại, chỉ đối chiếu, không chỉnh tồn" })
  handover(
    @Param("id", zId) id: number,
    @Body(new ZodBody(handoverBody)) body: z.infer<typeof handoverBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.documents.confirmHandover(id, body, user.id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá phiếu kiểm kê, hoàn tác phần tồn đã chỉnh" })
  remove(@Param("id", zId) id: number) {
    return this.documents.removeCheck(id);
  }
}
