import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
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
import {
  PartnersAdminService,
  partnerCreateBody,
  partnerDocumentBody,
  partnerProfileBody,
  partnerUserBody,
  partnersQuery,
} from "./partners-admin.service.js";
import { matrixBody, planBody, SubscriptionPlansService } from "./subscription-plans.service.js";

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
  @Get("status/:token")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Tra cứu trạng thái đăng ký bằng mã đã nhận lúc đăng ký" })
  status(@Param("token", new ZodBody(z.string().regex(/^[0-9a-f]{48}$/))) token: string) {
    return this.signups.statusByToken(token);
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

  @Get("matrix")
  @ApiOperation({
    summary: "Ma trận tính năng theo gói: số chi nhánh tối đa và tính năng từng gói",
  })
  matrix() {
    return this.plans.matrix();
  }

  @Put("matrix")
  @ApiOperation({ summary: "Lưu ma trận tính năng của nhiều gói cùng lúc" })
  saveMatrix(@Body(new ZodBody(matrixBody)) body: z.infer<typeof matrixBody>) {
    return this.plans.saveMatrix(body);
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
    return this.subscriptions.adminConfirm(id, body.amount, body.reference);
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

/** Hồ sơ đối tác đã duyệt: xem, sửa, cấp lại mật khẩu chủ (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-profiles")
export class PartnersAdminController {
  constructor(private readonly partners: PartnersAdminService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách đối tác đã duyệt" })
  list(@Query(new ZodBody(partnersQuery)) query: z.infer<typeof partnersQuery>) {
    return this.partners.list(query);
  }

  @Post()
  @ApiOperation({
    summary:
      "Tạo đối tác (duyệt ngay, tạo tài khoản chủ và gói dùng thử); trả mật khẩu tạm một lần",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(partnerCreateBody)) body: z.infer<typeof partnerCreateBody>,
  ) {
    return this.partners.create(user.id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá đối tác (xoá mềm, chỉ khi chưa còn sân)" })
  remove(@Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.partners.remove(id);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa hồ sơ đối tác (đại diện, pháp lý, ngân hàng, hoạt động)" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(partnerProfileBody)) body: z.infer<typeof partnerProfileBody>,
  ) {
    return this.partners.update(id, body, user.id);
  }

  @Get(":id/documents")
  @ApiOperation({ summary: "Tài liệu của đối tác: thẻ ngân hàng, xác minh, hợp đồng đã ký" })
  documents(@Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.partners.documents(id);
  }

  @Post(":id/documents")
  @ApiOperation({ summary: "Gắn tệp đã tải lên (PDF hoặc ảnh) vào hồ sơ đối tác" })
  addDocument(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(partnerDocumentBody)) body: z.infer<typeof partnerDocumentBody>,
  ) {
    return this.partners.addDocument(id, user.id, body);
  }

  @Delete(":id/documents/:documentId")
  @ApiOperation({ summary: "Gỡ tài liệu khỏi hồ sơ đối tác" })
  removeDocument(
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Param("documentId", new ZodBody(z.coerce.number().int().positive())) documentId: number,
  ) {
    return this.partners.removeDocument(id, documentId);
  }

  @Get(":id/history")
  @ApiOperation({
    summary: "Lịch sử hồ sơ: đăng ký, duyệt hoặc từ chối, bật hoặc tạm dừng hoạt động",
  })
  history(@Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.partners.history(id);
  }

  @Post(":id/reset-password")
  @ApiOperation({ summary: "Cấp lại mật khẩu tạm cho tài khoản chủ, trả một lần" })
  resetPassword(@Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.partners.resetPassword(id);
  }

  @Get(":id/users")
  @ApiOperation({ summary: "Tài khoản đăng nhập của đối tác (chủ và nhân viên)" })
  users(@Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.partners.users(id);
  }

  @Post(":id/users")
  @ApiOperation({ summary: "Thêm nhân viên đối tác, trả mật khẩu tạm một lần" })
  addUser(
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(partnerUserBody)) body: z.infer<typeof partnerUserBody>,
  ) {
    return this.partners.addUser(id, body);
  }

  @Post(":id/users/:userId/reset-password")
  @ApiOperation({ summary: "Cấp lại mật khẩu tạm cho một tài khoản của đối tác" })
  resetUserPassword(
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Param("userId", new ZodBody(z.string().uuid())) userId: string,
  ) {
    return this.partners.resetUserPassword(id, userId);
  }

  @Delete(":id/users/:userId")
  @ApiOperation({ summary: "Gỡ tài khoản nhân viên (không gỡ tài khoản chủ)" })
  removeUser(
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Param("userId", new ZodBody(z.string().uuid())) userId: string,
  ) {
    return this.partners.removeUser(id, userId);
  }
}
