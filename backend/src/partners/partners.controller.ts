import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import {
  approveBody,
  PartnerSignupsService,
  rejectBody,
  signupBody,
  signupQuery,
} from "./partner-signups.service.js";
import {
  checkoutBody,
  confirmBody,
  PartnerSubscriptionsService,
  paymentQuery,
} from "./partner-subscriptions.service.js";
import { planBody, SubscriptionPlansService } from "./subscription-plans.service.js";

const assignBody = z.object({
  planId: z.number().int().positive(),
  /** Hạn dùng (ISO); trống là không giới hạn */
  expiresAt: z.string().datetime().nullish(),
  isTrial: z.boolean().default(false),
});

/** Khách đăng ký làm đối tác và xem các gói đang bán (không cần đăng nhập) */
@ApiTags("partners")
@Controller("partner-signups")
export class PartnerSignupsPublicController {
  constructor(
    private readonly signups: PartnerSignupsService,
    private readonly plans: SubscriptionPlansService,
  ) {}

  @Public()
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Đăng ký làm đối tác (chờ admin duyệt)" })
  submit(@Body(new ZodBody(signupBody)) body: z.infer<typeof signupBody>) {
    return this.signups.submit(body);
  }

  @Public()
  @Get("plans")
  @ApiOperation({ summary: "Các gói dịch vụ đang bán" })
  list() {
    return this.plans.list(true);
  }
}

/** Duyệt đăng ký đối tác (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-signups")
export class PartnerSignupsAdminController {
  constructor(private readonly signups: PartnerSignupsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách đăng ký đối tác" })
  list(@Query(new ZodBody(signupQuery)) query: z.infer<typeof signupQuery>) {
    return this.signups.list(query);
  }

  @Post(":id/approve")
  @ApiOperation({
    summary: "Duyệt: tạo tài khoản chủ, tặng gói dùng thử, trả mật khẩu tạm một lần",
  })
  approve(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(approveBody)) body: z.infer<typeof approveBody>,
  ) {
    return this.signups.approve(id, user.id, body);
  }

  @Post(":id/reject")
  @ApiOperation({ summary: "Từ chối đăng ký kèm lý do" })
  reject(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(rejectBody)) body: z.infer<typeof rejectBody>,
  ) {
    return this.signups.reject(id, user.id, body);
  }
}

/** Gói dịch vụ, giao dịch phí gói và gán gói cho đối tác (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/subscription-plans")
export class SubscriptionPlansAdminController {
  constructor(
    private readonly plans: SubscriptionPlansService,
    private readonly subscriptions: PartnerSubscriptionsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Mọi gói dịch vụ" })
  list() {
    return this.plans.list();
  }

  @Post()
  @ApiOperation({ summary: "Tạo gói dịch vụ" })
  create(@Body(new ZodBody(planBody)) body: z.infer<typeof planBody>) {
    return this.plans.save(null, body);
  }

  @Get("payments")
  @ApiOperation({ summary: "Giao dịch phí gói của đối tác" })
  payments(@Query(new ZodBody(paymentQuery)) query: z.infer<typeof paymentQuery>) {
    return this.subscriptions.listPayments(query);
  }

  @Post("payments/:id/confirm")
  @ApiOperation({ summary: "Xác nhận đã nhận tiền phí gói: gia hạn cho đối tác" })
  confirm(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(confirmBody)) body: z.infer<typeof confirmBody>,
  ) {
    return this.subscriptions.adminConfirm(id, body.amount);
  }

  @Put("partners/:partnerId")
  @ApiOperation({ summary: "Gán hoặc đổi gói và hạn dùng cho đối tác" })
  assign(
    @Param("partnerId", new ZodBody(z.string().uuid())) partnerId: string,
    @Body(new ZodBody(assignBody)) body: z.infer<typeof assignBody>,
  ) {
    return this.subscriptions.adminAssign(
      partnerId,
      body.planId,
      body.expiresAt ? new Date(body.expiresAt) : null,
      body.isTrial,
    );
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa gói dịch vụ" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(planBody)) body: z.infer<typeof planBody>,
  ) {
    return this.plans.save(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá gói chưa có ai dùng" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.plans.remove(id);
  }
}

/** Đối tác xem gói của mình và thanh toán gia hạn (vẫn dùng được khi gói đã hết hạn) */
@ApiTags("partners")
@ApiBearerAuth()
@Kinds("partner")
@Controller("partner/subscription")
export class PartnerSubscriptionController {
  constructor(
    private readonly subscriptions: PartnerSubscriptionsService,
    private readonly plans: SubscriptionPlansService,
  ) {}

  private partnerOf(user: AuthUser) {
    if (!user.partnerId) throw apiError(403, "forbidden", "Tài khoản không thuộc đối tác.");
    return user.partnerId;
  }

  @Get()
  @ApiOperation({ summary: "Gói hiện tại, hạn dùng, các gói đang bán và giao dịch gần đây" })
  async mine(@CurrentUser() user: AuthUser) {
    const [mine, plans] = await Promise.all([
      this.subscriptions.mine(this.partnerOf(user)),
      this.plans.list(true),
    ]);
    return { ...mine, plans };
  }

  @Post("checkout")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Tạo giao dịch trả phí gói: trả mã chuyển khoản VietQR" })
  async checkout(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(checkoutBody)) body: z.infer<typeof checkoutBody>,
  ) {
    const partnerId = this.partnerOf(user);
    const current = (await this.subscriptions.mine(partnerId)).subscription;
    return this.subscriptions.checkout(
      partnerId,
      body.planId,
      body.periods,
      current !== null && current.state !== "trial",
    );
  }

  @Post("payments/:id/cancel")
  @ApiOperation({ summary: "Huỷ giao dịch đang chờ thanh toán" })
  cancel(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.subscriptions.cancel(this.partnerOf(user), id);
  }
}
