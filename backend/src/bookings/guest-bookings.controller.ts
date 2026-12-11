import { Body, Ip, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  guestCreateBody,
  guestLookupQuery,
  guestPhoneBody,
  guestSelfExtraBody,
  guestUpdateBody,
  quoteOrderBody,
} from "./bookings.schemas.js";
import { BookingSelfExtrasService } from "./booking-self-extras.service.js";
import { BookingsService } from "./bookings.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Giới hạn theo IP chặt hơn mặc định: các route này công khai, không cần đăng nhập */
const GUEST_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

/**
 * Đặt sân không cần đăng nhập (khách vãng lai). Đơn không gắn tài khoản; mã đơn kèm số điện thoại là cách tra cứu, sai
 * một trong hai đều báo không tìm thấy. Đơn của khách đã đăng ký không tra cứu được ở đây.
 */
@ApiTags("guest")
@Controller("guest/court-bookings")
export class GuestBookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly selfExtras: BookingSelfExtrasService,
  ) {}

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get("by-code/:code")
  @ApiOperation({
    summary: "Xem đơn công khai theo mã đơn (không cần số điện thoại)",
    description: "Tên và số điện thoại người đặt bị che; ghi chú không trả.",
  })
  byCode(@Param("code") code: string) {
    return this.bookings.publicByCode(code);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get("by-code/:code/transfer")
  @ApiOperation({ summary: "Thông tin chuyển khoản của đơn chờ thanh toán, theo mã đơn" })
  transferByCode(@Param("code") code: string) {
    return this.bookings.publicTransfer(code);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post("by-code/:code/payos")
  @ApiOperation({ summary: "Tạo link thanh toán PayOS cho đơn chờ thanh toán, theo mã đơn" })
  payosByCode(@Param("code") code: string) {
    return this.bookings.publicPayos(code);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get("packages")
  @ApiOperation({
    summary: "Gói nhiều buổi còn dùng được của một số điện thoại ở một sân",
    description:
      "Gói gắn theo số điện thoại (như 365sport); dùng id gói ở `customerPackageId` khi báo giá và đặt sân.",
  })
  packages(@Query("courtId") courtId: string, @Query("phone") phone: string) {
    const id = Number(courtId);
    if (!Number.isInteger(id) || id <= 0) return { items: [] };
    return this.bookings.guestUsablePackages(id, phone ?? "");
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get("payos-return/:orderCode")
  @ApiOperation({
    summary:
      "Kết quả thanh toán PayOS theo mã giao dịch (trang quay về sau khi thanh toán hoặc huỷ)",
    description: "Chỉ trả mã đơn và trạng thái. 404 khi mã giao dịch không có.",
  })
  payosReturn(@Param("orderCode") orderCode: string) {
    return this.bookings.payosReturn(orderCode);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post()
  @ApiBody(doc(guestCreateBody))
  @ApiOperation({
    summary: "Khách vãng lai đặt sân: đơn chờ thanh toán, tự huỷ sau 60 phút nếu chưa trả tiền",
    description:
      "Giới hạn theo IP như bản cũ: tối đa 3 đơn chờ cùng lúc và cách nhau 20 giây (429). Số điện thoại thuộc khách đã đăng ký đang bị chặn ở sân thì bị từ chối.",
  })
  create(
    @Body(new ZodBody(guestCreateBody)) body: z.infer<typeof guestCreateBody>,
    @Ip() ip: string,
  ) {
    return this.bookings.createForGuest(body, ip || null);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post(":code/extra")
  @ApiBody(doc(guestSelfExtraBody))
  @ApiOperation({
    summary:
      "Khách vãng lai đặt thêm dịch vụ và khung giờ vào đơn đã thanh toán, nhận QR phát sinh",
  })
  async extra(
    @Param("code") code: string,
    @Body(new ZodBody(guestSelfExtraBody)) body: z.infer<typeof guestSelfExtraBody>,
  ) {
    const row = await this.bookings.guestRow(code, body.phone);
    return this.selfExtras.add(row, body.extra, `guest:${row.buyer_phone}`, null);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post(":code/extra-charge-qr")
  @ApiBody(doc(guestPhoneBody))
  @ApiOperation({ summary: "Khách vãng lai tạo lại QR cho khoản phát sinh đang chờ" })
  async extraQr(
    @Param("code") code: string,
    @Body(new ZodBody(guestPhoneBody)) body: z.infer<typeof guestPhoneBody>,
  ) {
    const row = await this.bookings.guestRow(code, body.phone);
    return this.selfExtras.qr(row.id);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post("quote")
  @ApiBody(doc(quoteOrderBody))
  @ApiOperation({
    summary: "Báo giá cả đơn cho khách vãng lai: khuyến mãi, giảm nhiều khung, mã giảm giá",
  })
  quote(@Body(new ZodBody(quoteOrderBody)) body: z.infer<typeof quoteOrderBody>) {
    return this.bookings.quoteOrder(null, body);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get()
  @ApiOperation({
    summary: "Danh sách đơn của khách vãng lai theo số điện thoại (mới nhất trước, tối đa 50)",
    description:
      "Không gồm đơn của khách đã đăng ký; số điện thoại chưa có đơn trả danh sách rỗng.",
  })
  list(@Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>) {
    return this.bookings.guestList(query.phone);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get(":code/payment-status")
  @ApiOperation({
    summary: "Trạng thái đơn và thanh toán gọn, để app hỏi lại định kỳ",
  })
  paymentStatus(
    @Param("code") code: string,
    @Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>,
  ) {
    return this.bookings.guestPaymentStatus(code, query.phone);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get(":code/transfer")
  @ApiOperation({
    summary: "Thông tin chuyển khoản VietQR của đơn chờ thanh toán",
    description:
      "Trả mã QR, tài khoản nhận, số tiền còn phải chuyển và nội dung (mã đơn). `null` khi đơn không còn chờ thanh toán hoặc chưa cấu hình tài khoản nhận tiền.",
  })
  transfer(
    @Param("code") code: string,
    @Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>,
  ) {
    return this.bookings.guestTransfer(code, query.phone);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Post(":code/payos")
  @ApiOperation({ summary: "Tạo link thanh toán PayOS cho đơn chờ thanh toán của khách vãng lai" })
  payos(
    @Param("code") code: string,
    @Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>,
  ) {
    return this.bookings.guestPayos(code, query.phone);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Get(":code")
  @ApiOperation({
    summary: "Tra cứu đơn bằng mã đơn và số điện thoại, kèm trạng thái thanh toán",
  })
  lookup(
    @Param("code") code: string,
    @Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>,
  ) {
    return this.bookings.guestLookup(code, query.phone);
  }

  @Public()
  @Throttle(GUEST_THROTTLE)
  @Patch(":code")
  @ApiBody(doc(guestUpdateBody))
  @ApiOperation({
    summary: "Cập nhật tên, email, ghi chú hoặc token thiết bị của đơn đang chờ hoặc đã xác nhận",
  })
  update(
    @Param("code") code: string,
    @Body(new ZodBody(guestUpdateBody)) body: z.infer<typeof guestUpdateBody>,
  ) {
    return this.bookings.guestUpdate(code, body);
  }
}
