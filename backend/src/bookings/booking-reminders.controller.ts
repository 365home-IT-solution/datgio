import { Controller, Get, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { normalizePhone } from "../auth/credentials.js";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { BookingRemindersService } from "./booking-reminders.service.js";
import { guestLookupQuery } from "./bookings.schemas.js";

/** Thông báo trong ứng dụng của khách đã đăng nhập: nhắc nhận sân, nhắc sắp hết hạn thanh toán */
@ApiTags("court-notifications")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-notifications")
export class CourtNotificationsController {
  constructor(private readonly reminders: BookingRemindersService) {}

  @Get()
  @ApiOperation({ summary: "Thông báo của tôi (mới nhất trước) và số chưa đọc" })
  list(@CurrentUser() user: AuthUser) {
    return this.reminders.forCustomer(user.id);
  }

  @Post("read-all")
  @ApiOperation({ summary: "Đánh dấu đã đọc mọi thông báo" })
  readAll(@CurrentUser() user: AuthUser) {
    return this.reminders.readAllForCustomer(user.id);
  }
}

/** Thông báo của khách vãng lai, tra theo số điện thoại đã đặt (như tra cứu đơn) */
@ApiTags("guest")
@Controller("guest/court-notifications")
export class GuestCourtNotificationsController {
  constructor(private readonly reminders: BookingRemindersService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get()
  @ApiOperation({ summary: "Thông báo của khách vãng lai theo số điện thoại" })
  list(@Query(new ZodBody(guestLookupQuery)) query: z.infer<typeof guestLookupQuery>) {
    const phone = normalizePhone(query.phone);
    return phone ? this.reminders.forGuest(phone) : { items: [], unread: 0 };
  }
}
