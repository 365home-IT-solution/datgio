import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { BranchesService } from "./branches.service.js";
import { CatalogService } from "./catalog.service.js";
import { REVENUE_RANGES, RevenueService } from "./revenue.service.js";
import { CCCD_PATH } from "../media/private-files.service.js";
import { OrdersService } from "./orders.service.js";
import { RoomCalendarService } from "./room-calendar.service.js";
import { TodayService } from "./today.service.js";
import { RoomsService } from "./rooms.service.js";
import { zId, zPage, zText, zTime } from "./values.js";

/* ---------------- Schema body (zod), dùng cả cho Swagger ---------------- */

const zName = (label: string) =>
  z.string().trim().min(2, `Vui lòng nhập ${label}.`).max(255, "Tối đa 255 ký tự.");
const zMoney = z.number().min(0, "Không được âm.").max(1e12).nullable();
const zPercent = z.number().int().min(0).max(100).nullable();

const revenueQuery = z.object({ range: z.enum(REVENUE_RANGES).default("30d") });

const orderQuery = zPage.extend({
  stage: z.enum(["pending", "checked_in", "staying", "checked_out", "cancelled"]).optional(),
  q: z.string().trim().max(100).optional(),
  branchId: zId.optional(),
  payment: z
    .enum(["pending", "deposit", "paid", "failed", "cancelled_payment", "refunded"])
    .optional(),
});

const roomTypeBody = z.object({
  name: zName("tên loại phòng"),
  icon: zText(255),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0).max(100_000),
});

const amenityBody = roomTypeBody.extend({
  name: zName("tên tiện ích"),
  type: z.string().trim().min(1, "Vui lòng chọn nhóm tiện ích.").max(255),
});

const branchBody = z.object({
  name: zName("tên chi nhánh"),
  description: zText(5000),
  lodgingType: zText(255),
  managerName: zText(255),
  checkinTime: zTime,
  checkoutTime: zTime,
  /** Tỉnh/Thành phố, Phường/Xã hiện hành (provinces.open-api.vn v2); bỏ trống khi sửa = giữ nguyên */
  provinceCode: z.number().int().positive().nullable().optional(),
  provinceName: zText(100).optional(),
  wardCode: z.number().int().positive().nullable().optional(),
  wardName: zText(100).optional(),
  address: zText(255).optional(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  policy: zText(10_000),
  isActive: z.boolean(),
});

const roomBody = z.object({
  name: zName("tên phòng"),
  branchId: zId.nullable(),
  roomTypeId: zId.nullable(),
  bedType: zText(255),
  areaSqm: z.number().min(0).max(100_000).nullable(),
  shortDescription: zText(1000),
  description: zText(20_000),
  price: zMoney,
  priceUnit: zText(20),
  fullDayPrice: zMoney,
  discount: zMoney,
  vat: z.number().min(0).max(100).nullable(),
  wifi: zText(255),
  hotline: zText(255),
  address: zText(255),
  checkin: zTime,
  checkout: zTime,
  depositOneNight: zPercent,
  depositMultiNight: zPercent,
  depositMinNights: z.number().int().min(1).max(365).nullable(),
  isActive: z.boolean(),
  isTrend: z.boolean(),
  amenityIds: z.array(zId).max(200),
  specials: z
    .array(
      z.object({
        title: z.string().trim().min(1, "Vui lòng nhập tên đặc điểm.").max(255),
        description: zText(1000),
        icon: zText(255),
      }),
    )
    .max(30),
  photos: z
    .array(
      z.object({
        id: zId,
        altText: zText(255),
        title: zText(255),
        caption: zText(1000),
      }),
    )
    .max(50, "Tối đa 50 ảnh mỗi phòng."),
});

const roomQuery = zPage.extend({
  q: z.string().trim().max(100).optional(),
  branchId: zId.optional(),
  status: z.enum(["active", "hidden"]).optional(),
});

const roomId = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/i, "Mã phòng không hợp lệ.");

const orderPatch = z.object({
  guestName: zName("tên khách"),
  guestPhone: zText(20),
  note: zText(1000),
  guestCount: z.number().int().min(1).max(100).nullable(),
  paymentStatus: z.enum(["pending", "deposit", "paid", "failed", "cancelled_payment", "refunded"]),
  stage: z.enum(["pending", "checked_in", "staying", "checked_out"]),
  roomId: roomId,
  checkinAt: z.iso.datetime({ offset: true }),
  checkoutAt: z.iso.datetime({ offset: true }),
  amount: z.number().min(0).max(1e12),
  surcharge: z.number().min(0).max(1e12),
});

const orderBody = z.object({
  roomId: roomId,
  guestName: zName("tên khách"),
  guestPhone: zText(20),
  checkinAt: z.iso.datetime({ offset: true }),
  checkoutAt: z.iso.datetime({ offset: true }),
  amount: zMoney,
  surcharge: z.number().min(0).max(1e12).default(0),
  note: zText(1000),
  guestCount: z.number().int().min(1).max(100),
  paymentStatus: z.enum(["pending", "deposit", "paid", "failed", "cancelled_payment", "refunded"]),
  paymentMethod: z.enum(["cash", "transfer"]).nullable(),
  stage: z.enum(["pending", "checked_in", "staying", "checked_out"]),
  customerId: z.uuid().nullable(),
  services: z
    .array(
      z.object({
        serviceId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(30)
    .default([]),
  cccdFront: z.string().regex(CCCD_PATH, "Ảnh CCCD không hợp lệ.").nullable().default(null),
  cccdBack: z.string().regex(CCCD_PATH, "Ảnh CCCD không hợp lệ.").nullable().default(null),
});

const calendarQuery = z.object({ days: z.coerce.number().int().min(1).max(31).default(14) });

const serviceQuery = z.object({ branchId: zId.optional() });

const customerQuery = z.object({ q: z.string().trim().min(2).max(100) });

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/**
 * API quản trị phòng (chỉ tài khoản admin): loại phòng, tiện ích, chi nhánh, phòng.
 * Thêm bằng POST (đủ trường), sửa bằng PATCH (gửi trường cần đổi). Chưa có xoá: ẩn bằng `isActive`.
 */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin")
export class RoomsAdminController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly branches: BranchesService,
    private readonly rooms: RoomsService,
    private readonly revenue: RevenueService,
    private readonly today: TodayService,
    private readonly orders: OrdersService,
    private readonly calendar: RoomCalendarService,
  ) {}

  @Get("orders")
  @ApiOperation({
    summary: "Danh sách đặt phòng: lọc trạng thái, tìm mã đơn / tên / SĐT, phân trang",
  })
  orderList(@Query(new ZodBody(orderQuery)) query: z.infer<typeof orderQuery>) {
    return this.orders.list(query);
  }

  @Get("services")
  @ApiOperation({ summary: "Dịch vụ thêm đang bật, lọc theo chi nhánh" })
  serviceList(@Query(new ZodBody(serviceQuery)) query: z.infer<typeof serviceQuery>) {
    return this.orders.services(query.branchId);
  }

  @Get("customers")
  @ApiOperation({ summary: "Tìm thành viên theo tên hoặc số điện thoại (tối đa 8 kết quả)" })
  customerSearch(@Query(new ZodBody(customerQuery)) query: z.infer<typeof customerQuery>) {
    return this.orders.findCustomers(query.q);
  }

  @Get("orders/:id")
  @ApiOperation({ summary: "Chi tiết một đơn đặt phòng" })
  order(@Param("id", new ZodBody(zId)) id: number) {
    return this.orders.get(id);
  }

  @Patch("orders/:id")
  @ApiBody(doc(orderPatch))
  updateOrder(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(orderPatch)) body: z.infer<typeof orderPatch>,
  ) {
    return this.orders.update(id, body);
  }

  @Post("orders/:id/cancel")
  @ApiOperation({ summary: "Huỷ đơn đặt phòng" })
  cancelOrder(@Param("id", new ZodBody(zId)) id: number) {
    return this.orders.cancel(id);
  }

  @Post("orders")
  @ApiOperation({ summary: "Tạo đặt phòng thủ công cho một phòng" })
  @ApiBody(doc(orderBody))
  createOrder(@Body(new ZodBody(orderBody)) body: z.infer<typeof orderBody>) {
    return this.orders.create(body);
  }

  @Get("today")
  @ApiOperation({ summary: "Đặt phòng hôm nay, tin nhắn chưa đọc, nhật ký nhận / trả phòng" })
  todayOverview() {
    return this.today.overview();
  }

  @Get("court-stats")
  @ApiOperation({ summary: "Số sân đang hiển thị, đang ẩn, chưa có giá, chưa gán đối tác" })
  courtStats() {
    return this.today.courtStats();
  }

  @Get("revenue")
  @ApiOperation({
    summary:
      "Doanh thu và đơn đặt phòng theo kỳ: hôm nay, hôm qua, 7 / 30 ngày, tháng này, tháng trước, năm",
  })
  revenueOverview(@Query(new ZodBody(revenueQuery)) query: z.infer<typeof revenueQuery>) {
    return this.revenue.overview(query.range);
  }

  /* ---------- Loại phòng ---------- */

  @Get("room-types")
  @ApiOperation({ summary: "Danh sách loại phòng (kèm số phòng)" })
  roomTypes() {
    return this.catalog.roomTypes();
  }

  @Post("room-types")
  @ApiBody(doc(roomTypeBody))
  createRoomType(@Body(new ZodBody(roomTypeBody)) body: z.infer<typeof roomTypeBody>) {
    return this.catalog.createRoomType(body);
  }

  @Patch("room-types/:id")
  @ApiBody(doc(roomTypeBody.partial()))
  updateRoomType(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(roomTypeBody.partial())) body: Partial<z.infer<typeof roomTypeBody>>,
  ) {
    return this.catalog.updateRoomType(id, body);
  }

  /* ---------- Tiện ích ---------- */

  @Get("amenities")
  @ApiOperation({ summary: "Danh sách tiện ích dùng chung (kèm số phòng)" })
  amenities() {
    return this.catalog.amenities();
  }

  @Post("amenities")
  @ApiBody(doc(amenityBody))
  createAmenity(@Body(new ZodBody(amenityBody)) body: z.infer<typeof amenityBody>) {
    return this.catalog.createAmenity(body);
  }

  @Patch("amenities/:id")
  @ApiBody(doc(amenityBody.partial()))
  updateAmenity(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(amenityBody.partial())) body: Partial<z.infer<typeof amenityBody>>,
  ) {
    return this.catalog.updateAmenity(id, body);
  }

  /* ---------- Chi nhánh ---------- */

  @Get("branches")
  @ApiOperation({ summary: "Danh sách chi nhánh (kèm số phòng)" })
  branchList() {
    return this.branches.list();
  }

  @Get("branches/:id")
  branch(@Param("id", new ZodBody(zId)) id: number) {
    return this.branches.get(id);
  }

  @Post("branches")
  @ApiBody(doc(branchBody))
  createBranch(@Body(new ZodBody(branchBody)) body: z.infer<typeof branchBody>) {
    return this.branches.create(body);
  }

  @Patch("branches/:id")
  @ApiBody(doc(branchBody.partial()))
  updateBranch(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(branchBody.partial())) body: Partial<z.infer<typeof branchBody>>,
  ) {
    return this.branches.update(id, body);
  }

  /* ---------- Phòng ---------- */

  @Get("rooms")
  @ApiOperation({
    summary: "Danh sách phòng: tìm theo tên, lọc chi nhánh / trạng thái, phân trang",
  })
  roomList(@Query(new ZodBody(roomQuery)) query: z.infer<typeof roomQuery>) {
    return this.rooms.list(query);
  }

  @Get("rooms/stats")
  @ApiOperation({ summary: "Số liệu phòng cho trang Tổng quan (đặt trước rooms/:id)" })
  roomStats() {
    return this.rooms.stats();
  }

  @Get("rooms/:id/calendar")
  @ApiOperation({
    summary: "Lịch khung giờ của phòng (trống / đã có khách) cho admin chọn khi tạo booking",
  })
  roomCalendar(
    @Param("id", new ZodBody(roomId)) id: string,
    @Query(new ZodBody(calendarQuery)) query: z.infer<typeof calendarQuery>,
  ) {
    return this.calendar.get(id, query.days);
  }

  @Get("rooms/:id")
  room(@Param("id", new ZodBody(roomId)) id: string) {
    return this.rooms.get(id);
  }

  @Post("rooms")
  @ApiBody(doc(roomBody))
  createRoom(@Body(new ZodBody(roomBody)) body: z.infer<typeof roomBody>) {
    return this.rooms.create(body);
  }

  @Patch("rooms/:id")
  @ApiBody(doc(roomBody.partial()))
  updateRoom(
    @Param("id", new ZodBody(roomId)) id: string,
    @Body(new ZodBody(roomBody.partial())) body: Partial<z.infer<typeof roomBody>>,
  ) {
    return this.rooms.update(id, body);
  }
}
