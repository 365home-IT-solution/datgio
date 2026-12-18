import { Body, Ip, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId, zPage } from "../common/values.js";
import {
  adminCancelBody,
  adminCollectBody,
  adminCreateBookingBody,
  adminExportQuery,
  adminPricingBody,
  adminListQuery,
  adminUpdateBody,
  availabilityQuery,
  availableCourtsQuery,
  calendarQuery,
  cancelBody,
  checkInBody,
  completeRefundBody,
  checkInScanBody,
  createBookingBody,
  deleteBookingsBody,
  paymentListQuery,
  quoteOrderBody,
  selfExtraBody,
  refundListQuery,
  rescheduleBody,
  weatherRescheduleBody,
  rejectReviewBody,
  reviewBody,
  slotBody,
} from "./bookings.schemas.js";
import { BookingSelfExtrasService } from "./booking-self-extras.service.js";
import { ADMIN_HOLD_MINUTES, BookingsService } from "./bookings.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const mineQuery = zPage.extend({ courtId: z.coerce.number().int().positive().optional() });

/** Giờ trống và báo giá: công khai, không cần đăng nhập */
@ApiTags("courts")
@Controller("courts")
export class CourtAvailabilityController {
  constructor(private readonly bookings: BookingsService) {}

  @Public()
  @Get("available")
  @ApiOperation({
    summary: "Mã các sân còn khung giờ trống trong khoảng giờ của một ngày",
    description:
      "Khung giờ của sân chỉ cần giao với khoảng giờ tìm (như tìm sân theo giờ của 365sport); khung qua đêm, đã qua, đã đặt, đang giữ hoặc bị chặn không tính.",
  })
  async available(
    @Query(new ZodBody(availableCourtsQuery)) query: z.infer<typeof availableCourtsQuery>,
  ) {
    return {
      date: query.date,
      timeFrom: query.timeFrom,
      timeTo: query.timeTo,
      courtIds: await this.bookings.availableCourtIds(query.date, query.fromMinute, query.toMinute),
    };
  }

  @Public()
  @Get(":id/availability")
  @ApiOperation({
    summary: "Lưới giờ của các sân chơi trong một ngày",
    description:
      "Mỗi ô 30 phút: free (trống), booked (đã đặt), held (đang giữ), past (đã qua), kèm giá.",
  })
  availability(
    @Param("id", new ZodBody(zId)) id: number,
    @Query(new ZodBody(availabilityQuery)) query: z.infer<typeof availabilityQuery>,
  ) {
    return this.bookings.availability(id, query.date);
  }

  @Public()
  @Get(":id/payment-ready")
  @ApiOperation({
    summary: "Sân đã có tài khoản nhận tiền chưa (chưa có thì chưa nhận đặt online)",
  })
  async paymentReady(@Param("id", new ZodBody(zId)) id: number) {
    return { ready: await this.bookings.isPaymentReady(BigInt(id)) };
  }

  @Public()
  @Get(":courtId/units/:unitId/calendar")
  @ApiOperation({
    summary: "Lưới ngày × khung giờ (mỗi giờ) của một sân chơi",
    description:
      "Mỗi ô có giá và trạng thái free (trống), booked (đã đặt), held (đang giữ chỗ), past (đã qua). Mặc định 14 ngày từ hôm nay.",
  })
  calendar(
    @Param("courtId", new ZodBody(zId)) courtId: number,
    @Param("unitId", new ZodBody(zId)) unitId: number,
    @Query(new ZodBody(calendarQuery)) query: z.infer<typeof calendarQuery>,
  ) {
    return this.bookings.unitCalendar(courtId, unitId, query.from, query.days);
  }

  @Public()
  @Post(":id/quote")
  @ApiBody(doc(slotBody))
  @ApiOperation({ summary: "Báo giá một khung giờ theo bảng giá (không giữ chỗ)" })
  quote(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(slotBody)) body: z.infer<typeof slotBody>,
  ) {
    return this.bookings.quote(id, body);
  }
}

/** Khách đặt sân: giữ chỗ tạm, tạo đơn, xem và huỷ đơn của mình */
@ApiTags("court-bookings")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-bookings")
export class CourtBookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly selfExtras: BookingSelfExtrasService,
  ) {}

  @Post("holds/:courtId")
  @ApiBody(doc(slotBody))
  @ApiOperation({ summary: "Giữ chỗ tạm 15 phút cho một khung giờ" })
  hold(
    @CurrentUser() user: AuthUser,
    @Param("courtId", new ZodBody(zId)) courtId: number,
    @Body(new ZodBody(slotBody)) body: z.infer<typeof slotBody>,
  ) {
    return this.bookings.hold(user, courtId, body);
  }

  @Delete("holds/:holdId")
  @ApiOperation({ summary: "Bỏ giữ chỗ" })
  release(@CurrentUser() user: AuthUser, @Param("holdId", new ZodBody(zId)) holdId: number) {
    return this.bookings.releaseHold(user, holdId);
  }

  @Post(":code/extra")
  @ApiBody(doc(selfExtraBody))
  @ApiOperation({
    summary: "Tự đặt thêm dịch vụ và khung giờ vào đơn đã thanh toán, nhận QR cho khoản phát sinh",
    description:
      "Trả `diff` (số còn phải chuyển) và `charge` (QR VietQR hạn 15 phút, null nếu không phát sinh).",
  })
  async extra(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @Body(new ZodBody(selfExtraBody)) body: z.infer<typeof selfExtraBody>,
  ) {
    const row = await this.bookings.customerRow(user, code);
    return this.selfExtras.add(row, body, `customer:${user.id}`, user.id);
  }

  @Post(":code/extra-charge-qr")
  @ApiOperation({ summary: "Tạo lại QR cho khoản phát sinh đang chờ thanh toán (QR cũ hết hạn)" })
  async extraQr(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    const row = await this.bookings.customerRow(user, code);
    return this.selfExtras.qr(row.id);
  }

  @Post("quote")
  @ApiBody(doc(quoteOrderBody))
  @ApiOperation({
    summary:
      "Báo giá cả đơn: khuyến mãi, giảm nhiều khung hoặc cả ngày và mã giảm giá (kể cả mã cá nhân)",
  })
  quote(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(quoteOrderBody)) body: z.infer<typeof quoteOrderBody>,
  ) {
    return this.bookings.quoteOrder(user, body);
  }

  @Post()
  @ApiBody(doc(createBookingBody))
  @ApiOperation({
    summary: "Đặt sân: tạo đơn chờ thanh toán (tự huỷ sau 60 phút nếu chưa trả tiền)",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(createBookingBody)) body: z.infer<typeof createBookingBody>,
    @Ip() ip: string,
  ) {
    return this.bookings.createForCustomer(user, body, ip || null);
  }

  @Get()
  @ApiOperation({ summary: "Đơn đặt sân của tôi" })
  mine(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(mineQuery)) query: z.infer<typeof mineQuery>,
  ) {
    return this.bookings.mine(user, query.page, query.limit, query.courtId);
  }

  @Get(":code/check-in-code")
  @ApiOperation({
    summary: "Mã nhận sân và nội dung QR của đơn (đơn đã thanh toán)",
    description:
      "Nhân viên quét QR hoặc nhập mã để nhận sân; hợp lệ từ 30 phút trước giờ chơi đến hết giờ.",
  })
  checkInCode(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.bookings.checkInCodeFor(user, code);
  }

  @Get(":code/transfer")
  @ApiOperation({
    summary: "Thông tin chuyển khoản VietQR của đơn chờ thanh toán",
    description: "`null` khi đơn không còn chờ thanh toán hoặc chưa cấu hình tài khoản nhận tiền.",
  })
  transfer(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.bookings.customerTransfer(user, code);
  }

  @Post(":code/payos")
  @ApiOperation({
    summary: "Tạo link thanh toán PayOS cho đơn chờ thanh toán",
    description:
      "Dùng lại link còn hạn cùng số tiền. 409 khi sân chưa bật PayOS hoặc đơn không còn khoản cần trả.",
  })
  payos(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.bookings.customerPayos(user, code);
  }

  @Get(":code")
  @ApiOperation({ summary: "Chi tiết một đơn của tôi" })
  detail(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.bookings.detailByCode(user, code);
  }

  @Get(":code/cancel-preview")
  @ApiOperation({
    summary: "Xem trước huỷ đơn: có huỷ được không, hoàn bao nhiêu, chính sách của chi nhánh",
  })
  cancelPreview(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.bookings.cancelPreview(user, code);
  }

  @Post(":code/cancel")
  @ApiBody(doc(cancelBody))
  @ApiOperation({
    summary: "Huỷ đơn",
    description:
      "Đơn chưa thanh toán huỷ ngay. Đơn đã thanh toán: gửi yêu cầu huỷ (requested = true) để admin duyệt; tiền hoàn theo mốc giờ của chi nhánh.",
  })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @Body(new ZodBody(cancelBody)) body: z.infer<typeof cancelBody>,
  ) {
    return this.bookings.cancel(user, { code }, { reason: body.reason });
  }

  @Post(":code/reschedule")
  @ApiBody(doc(rescheduleBody))
  @ApiOperation({
    summary: "Đổi giờ / đổi sân của đơn mình",
    description:
      "Dịch cả đơn sao cho khung giờ sớm nhất bắt đầu ở `date` lúc `startMinute` (giữ độ dài từng khung), `unitId` chuyển sang sân chơi khác của cơ sở. Chỉ đơn đã thanh toán, đổi tối đa 1 lần, trước giờ chơi ít nhất 6 giờ, khung mới không đắt hơn. `dryRun = true` chỉ xem trước.",
  })
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @Body(new ZodBody(rescheduleBody)) body: z.infer<typeof rescheduleBody>,
  ) {
    return this.bookings.rescheduleForCustomer(user, code, body);
  }
}

/** Quản lý đơn đặt sân (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-bookings")
export class CourtBookingsAdminController {
  constructor(private readonly bookings: BookingsService) {}

  @Kinds("admin", "partner")
  @Post("holds/:courtId")
  @ApiBody(doc(slotBody))
  @ApiOperation({
    summary: "Admin giữ chỗ tạm 5 phút một khung giờ đang chọn khi tạo đơn",
    description:
      "Khách và admin khác thấy ô này đang giữ và không đặt trùng được; gọi lại để làm mới hạn. Đơn tạo xong tự dùng lại ô đã giữ.",
  })
  hold(
    @CurrentUser() user: AuthUser,
    @Param("courtId", new ZodBody(zId)) courtId: number,
    @Body(new ZodBody(slotBody)) body: z.infer<typeof slotBody>,
  ) {
    return this.bookings.hold(user, courtId, body, ADMIN_HOLD_MINUTES);
  }

  @Kinds("admin", "partner")
  @Delete("holds/:holdId")
  @ApiOperation({ summary: "Admin bỏ giữ chỗ của chính mình" })
  release(@CurrentUser() user: AuthUser, @Param("holdId", new ZodBody(zId)) holdId: number) {
    return this.bookings.releaseHold(user, holdId);
  }

  @Delete()
  @ApiBody(doc(deleteBookingsBody))
  @ApiOperation({
    summary: "Xoá hẳn nhiều đơn đặt sân (không khôi phục được)",
    description: "Không kiểm tra trạng thái đơn. Mã không tồn tại được bỏ qua và trả ở `notFound`.",
  })
  removeMany(@Body(new ZodBody(deleteBookingsBody)) body: z.infer<typeof deleteBookingsBody>) {
    return this.bookings.deleteBookings(body.ids);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá hẳn một đơn đặt sân (không khôi phục được)" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.deleteBookings([id]);
  }

  @Kinds("admin", "partner")
  @Get()
  @ApiOperation({ summary: "Danh sách đơn đặt sân, kèm số đơn theo trạng thái" })
  list(@Query(new ZodBody(adminListQuery)) query: z.infer<typeof adminListQuery>) {
    return this.bookings.adminList(query);
  }

  @Kinds("admin", "partner")
  @Get("export")
  @ApiOperation({
    summary: "Xuất đơn đặt sân ra CSV (mở được bằng Excel) theo bộ lọc của danh sách",
    description:
      "Trả `{ filename, csv, count, truncated }`; tối đa 5.000 đơn mới nhất, `truncated` báo còn đơn chưa xuất.",
  })
  export(@Query(new ZodBody(adminExportQuery)) query: z.infer<typeof adminExportQuery>) {
    return this.bookings.adminExport(query);
  }

  @Kinds("admin", "partner")
  @Post("preview")
  @ApiBody(doc(adminPricingBody))
  @ApiOperation({
    summary: "Xem trước giá đơn tại quầy: từng khung giờ, dịch vụ, phụ thu và tổng (không lưu)",
  })
  preview(@Body(new ZodBody(adminPricingBody)) body: z.infer<typeof adminPricingBody>) {
    return this.bookings.previewForAdmin(body);
  }

  @Kinds("admin", "partner")
  @Post()
  @ApiBody(doc(adminCreateBookingBody))
  @ApiOperation({
    summary:
      "Tạo đơn tại quầy (xác nhận ngay hoặc chờ cọc, ghi nhận tiền đã thu, dịch vụ, phụ thu)",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(adminCreateBookingBody)) body: z.infer<typeof adminCreateBookingBody>,
  ) {
    return this.bookings.createForAdmin(user, body);
  }

  @Kinds("admin", "partner")
  @Post("check-in-scan")
  @ApiBody(doc(checkInScanBody))
  @ApiOperation({ summary: "Nhận sân bằng nội dung mã QR của khách (luôn phải trong khung giờ)" })
  checkInScan(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(checkInScanBody)) body: z.infer<typeof checkInScanBody>,
  ) {
    return this.bookings.checkInScan(user, body.payload);
  }

  @Kinds("admin", "partner")
  @Post(":id/check-in")
  @ApiBody(doc(checkInBody))
  @ApiOperation({
    summary: "Nhận sân",
    description:
      "Đơn đã xác nhận, từ 30 phút trước giờ chơi đến hết giờ. `force` bỏ qua khung giờ.",
  })
  checkIn(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(checkInBody)) body: z.infer<typeof checkInBody>,
  ) {
    return this.bookings.checkIn(user, { id }, body);
  }

  @Kinds("admin", "partner")
  @Post(":id/check-out")
  @ApiOperation({ summary: "Trả sân (phải nhận sân trước); đơn chuyển sang hoàn thành" })
  checkOut(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.checkOut(user, id);
  }

  @Kinds("admin", "partner")
  @Get(":id/transfer")
  @ApiOperation({
    summary:
      "Thông tin chuyển khoản và mã VietQR của đơn (đơn chờ thanh toán hoặc khoản phát sinh còn hạn)",
    description: "Null khi đơn không cần thu tiền hoặc sân chưa có tài khoản nhận tiền.",
  })
  transfer(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.adminTransfer(BigInt(id));
  }

  @Kinds("admin", "partner")
  @Post(":id/payos")
  @ApiOperation({ summary: "Tạo link thanh toán PayOS cho đơn để gửi khách" })
  payos(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.adminPayos(BigInt(id));
  }

  @Kinds("admin", "partner")
  @Get(":id")
  detail(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.adminDetail(id);
  }

  @Kinds("admin", "partner")
  @Patch(":id")
  @ApiBody(doc(adminUpdateBody))
  @ApiOperation({
    summary:
      "Đổi trạng thái (confirmed, no_show), ghi chú nội bộ và thông tin người đặt (tên, SĐT, email, đội, mô tả, ghi chú); hoàn thành qua Trả sân",
  })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(adminUpdateBody)) body: z.infer<typeof adminUpdateBody>,
  ) {
    return this.bookings.adminUpdate(id, body);
  }

  @Kinds("admin", "partner")
  @Post(":id/collect")
  @ApiBody(doc(adminCollectBody))
  @ApiOperation({ summary: "Ghi nhận thu tiền tại quầy" })
  collect(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(adminCollectBody)) body: z.infer<typeof adminCollectBody>,
  ) {
    return this.bookings.adminCollect(user, id, body);
  }

  @Kinds("admin", "partner")
  @Post(":id/cancel-request/approve")
  @ApiBody(doc(reviewBody))
  @ApiOperation({ summary: "Duyệt yêu cầu huỷ: huỷ thật, hoàn theo chính sách tại lúc duyệt" })
  approveCancel(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(reviewBody)) body: z.infer<typeof reviewBody>,
  ) {
    return this.bookings.approveCancelRequest(user, id, body.note ?? null);
  }

  @Kinds("admin", "partner")
  @Post(":id/cancel-request/reject")
  @ApiBody(doc(rejectReviewBody))
  @ApiOperation({
    summary: "Từ chối yêu cầu huỷ (bắt buộc có lý do): đơn giữ nguyên, khách được gửi lại",
  })
  rejectCancel(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(rejectReviewBody)) body: z.infer<typeof rejectReviewBody>,
  ) {
    return this.bookings.rejectCancelRequest(user, id, body.note);
  }

  @Kinds("admin", "partner")
  @Post(":id/cancel")
  @ApiBody(doc(adminCancelBody))
  @ApiOperation({
    summary: "Huỷ đơn trực tiếp",
    description:
      "`refundAmount` bỏ trống = tiền hoàn theo chính sách của chi nhánh (sửa được từ 0 đến số đã thu). Trả `refundDue` là khoản hoàn chờ xử lý.",
  })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(adminCancelBody)) body: z.infer<typeof adminCancelBody>,
  ) {
    return this.bookings.cancel(user, { id }, body);
  }

  @Kinds("admin", "partner")
  @Get(":id/weather")
  @ApiOperation({
    summary: "Đơn có áp dụng được chính sách thời tiết không, lý do nếu không và số tiền hoàn 100%",
    description:
      "Chỉ sân ngoài trời, đơn đã thanh toán, chưa xử lý thời tiết, khung giờ sớm nhất từ hôm nay đến 3 ngày tới.",
  })
  weather(@Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.weatherStatusOf(id);
  }

  @Kinds("admin", "partner")
  @Post(":id/weather-refund")
  @ApiOperation({
    summary: "Hoàn tiền 100% do thời tiết xấu cho một đơn đủ điều kiện",
    description: "Đơn bị huỷ, trả khung giờ, số đã thu thành khoản hoàn chờ xử lý.",
  })
  weatherRefund(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.bookings.weatherRefund(user, id);
  }

  @Kinds("admin", "partner")
  @Post(":id/weather-reschedule")
  @ApiBody(doc(weatherRescheduleBody))
  @ApiOperation({
    summary: "Đổi lịch do thời tiết xấu cho một đơn đủ điều kiện, có thể thu phí đổi lịch",
    description:
      "Tổng tiền giữ nguyên cộng phí đổi lịch (phụ thu phải thu thêm). Khung giờ mới phải còn trống. `dryRun = true` chỉ xem trước.",
  })
  weatherReschedule(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(weatherRescheduleBody)) body: z.infer<typeof weatherRescheduleBody>,
  ) {
    return this.bookings.weatherReschedule(user, id, body);
  }

  @Kinds("admin", "partner")
  @Post(":id/reschedule")
  @ApiBody(doc(rescheduleBody))
  @ApiOperation({
    summary: "Đổi giờ / đổi sân của đơn",
    description:
      "Không giới hạn số lần hay thời gian; cho phép khung giờ đắt hơn hoặc rẻ hơn. Giá và tiền còn phải thu tính lại; khoản đã thu dư ra thành khoản hoàn chờ xử lý (`refundDue`). `dryRun = true` chỉ xem giá mới, không lưu.",
  })
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(rescheduleBody)) body: z.infer<typeof rescheduleBody>,
  ) {
    return this.bookings.rescheduleForAdmin(user, id, body);
  }
}

/** Hoàn tiền cho khách khi huỷ đơn (chỉ admin): danh sách chờ xử lý / đã hoàn và xác nhận đã hoàn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-refunds")
export class CourtRefundsAdminController {
  constructor(private readonly bookings: BookingsService) {}

  @Kinds("admin", "partner")
  @Get()
  @ApiOperation({ summary: "Các khoản hoàn tiền (mặc định chờ xử lý), kèm tổng chờ hoàn" })
  list(@Query(new ZodBody(refundListQuery)) query: z.infer<typeof refundListQuery>) {
    return this.bookings.refunds(query);
  }

  @Kinds("admin", "partner")
  @Post(":id/complete")
  @ApiBody(doc(completeRefundBody))
  @ApiOperation({ summary: "Xác nhận đã hoàn tiền cho khách (tiền mặt hoặc chuyển khoản)" })
  complete(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(completeRefundBody)) body: z.infer<typeof completeRefundBody>,
  ) {
    return this.bookings.completeRefund(user, id, body);
  }
}

/** Giao dịch thanh toán và hoàn tiền của mọi đơn (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-payments")
export class CourtPaymentsAdminController {
  constructor(private readonly bookings: BookingsService) {}

  @Kinds("admin", "partner")
  @Get()
  @ApiOperation({
    summary: "Danh sách giao dịch (thu và hoàn), lọc theo loại, trạng thái, phương thức",
  })
  list(@Query(new ZodBody(paymentListQuery)) query: z.infer<typeof paymentListQuery>) {
    return this.bookings.listPayments(query);
  }
}
