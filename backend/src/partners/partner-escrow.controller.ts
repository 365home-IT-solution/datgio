import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  adjustBody,
  applyBody,
  claimBody,
  claimQuery,
  claimResolveBody,
  deductionBody,
  depositBody,
  disputeBody,
  escrowQuery,
  PartnerEscrowService,
  resolveBody,
  reverseBody,
  settingsBody,
} from "./partner-escrow.service.js";

const uuid = new ZodBody(z.string().uuid());
const id = new ZodBody(zId);

/** Ký quỹ của đối tác: số dư, nạp, điều chỉnh, khoản trừ và khiếu nại (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-escrow")
export class PartnerEscrowAdminController {
  constructor(private readonly escrow: PartnerEscrowService) {}

  @Get()
  @ApiOperation({ summary: "Số dư ký quỹ của các đối tác, lọc theo thiếu quỹ, tạm ngưng" })
  overview(@Query(new ZodBody(escrowQuery)) query: z.infer<typeof escrowQuery>) {
    return this.escrow.overview(query);
  }

  @Get(":partnerId")
  @ApiOperation({ summary: "Cài đặt, nạp tiền, khoản trừ và sổ ký quỹ của một đối tác" })
  get(@Param("partnerId", uuid) partnerId: string) {
    return this.escrow.get(partnerId);
  }

  @Put(":partnerId/settings")
  @ApiOperation({ summary: "Mức ký quỹ tối thiểu, ngày áp dụng và hạn bổ sung" })
  settings(
    @Param("partnerId", uuid) partnerId: string,
    @Body(new ZodBody(settingsBody)) body: z.infer<typeof settingsBody>,
  ) {
    return this.escrow.saveSettings(partnerId, body);
  }

  @Post(":partnerId/terminate")
  @ApiOperation({ summary: "Chấm dứt ký quỹ khi số dư đã về 0" })
  terminate(@Param("partnerId", uuid) partnerId: string) {
    return this.escrow.setTerminated(partnerId, true);
  }

  @Post(":partnerId/reopen")
  @ApiOperation({ summary: "Mở lại ký quỹ đã chấm dứt" })
  reopen(@Param("partnerId", uuid) partnerId: string) {
    return this.escrow.setTerminated(partnerId, false);
  }

  @Post(":partnerId/deposits")
  @ApiOperation({ summary: "Ghi nhận đối tác nạp ký quỹ" })
  deposit(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Body(new ZodBody(depositBody)) body: z.infer<typeof depositBody>,
  ) {
    return this.escrow.deposit(user, partnerId, body);
  }

  @Post(":partnerId/adjustments")
  @ApiOperation({ summary: "Điều chỉnh số dư (cộng hoặc trừ) kèm lý do" })
  adjust(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Body(new ZodBody(adjustBody)) body: z.infer<typeof adjustBody>,
  ) {
    return this.escrow.adjust(user, partnerId, body);
  }

  @Post(":partnerId/deductions")
  @ApiOperation({ summary: "Lập khoản trừ ký quỹ, đối tác có hạn để phản hồi" })
  createDeduction(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Body(new ZodBody(deductionBody)) body: z.infer<typeof deductionBody>,
  ) {
    return this.escrow.createDeduction(user, partnerId, body);
  }

  @Post(":partnerId/deductions/:deductionId/dispute")
  @ApiOperation({ summary: "Ghi nhận đối tác khiếu nại khoản trừ" })
  dispute(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Param("deductionId", id) deductionId: number,
    @Body(new ZodBody(disputeBody)) body: z.infer<typeof disputeBody>,
  ) {
    return this.escrow.dispute(user, partnerId, deductionId, body);
  }

  @Post(":partnerId/deductions/:deductionId/apply")
  @ApiOperation({ summary: "Áp dụng khoản trừ (sau hạn phản hồi hoặc khi đối tác đồng ý)" })
  apply(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Param("deductionId", id) deductionId: number,
    @Body(new ZodBody(applyBody)) body: z.infer<typeof applyBody>,
  ) {
    return this.escrow.apply(user, partnerId, deductionId, body);
  }

  @Post(":partnerId/deductions/:deductionId/resolve")
  @ApiOperation({ summary: "Giải quyết khiếu nại: giữ nguyên, giảm hoặc miễn" })
  resolve(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Param("deductionId", id) deductionId: number,
    @Body(new ZodBody(resolveBody)) body: z.infer<typeof resolveBody>,
  ) {
    return this.escrow.resolve(user, partnerId, deductionId, body);
  }

  @Post(":partnerId/deductions/:deductionId/reverse")
  @ApiOperation({ summary: "Hoàn lại khoản đã trừ (thêm dòng sổ cộng lại)" })
  reverse(
    @CurrentUser() user: AuthUser,
    @Param("partnerId", uuid) partnerId: string,
    @Param("deductionId", id) deductionId: number,
    @Body(new ZodBody(reverseBody)) body: z.infer<typeof reverseBody>,
  ) {
    return this.escrow.reverse(user, partnerId, deductionId, body);
  }

  @Delete(":partnerId/deductions/:deductionId")
  @ApiOperation({ summary: "Huỷ khoản trừ chưa áp dụng" })
  cancel(
    @Param("partnerId", uuid) partnerId: string,
    @Param("deductionId", id) deductionId: number,
  ) {
    return this.escrow.cancel(partnerId, deductionId);
  }
}

/** Yêu cầu hoàn tiền cho khách mà đối tác phải xử lý trong hạn */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-refund-claims")
export class PartnerRefundClaimsAdminController {
  constructor(private readonly escrow: PartnerEscrowService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách yêu cầu hoàn, lọc theo trạng thái và quá hạn" })
  list(@Query(new ZodBody(claimQuery)) query: z.infer<typeof claimQuery>) {
    return this.escrow.claims(query);
  }

  @Post()
  @ApiOperation({ summary: "Lập yêu cầu hoàn tiền cho một đơn" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(claimBody)) body: z.infer<typeof claimBody>,
  ) {
    return this.escrow.createClaim(user, body);
  }

  @Post(":id/resolve")
  @ApiOperation({ summary: "Ghi nhận đã hoàn tiền (chuyển khoản, tiền mặt hoặc trừ ký quỹ)" })
  resolve(
    @CurrentUser() user: AuthUser,
    @Param("id", id) claimId: number,
    @Body(new ZodBody(claimResolveBody)) body: z.infer<typeof claimResolveBody>,
  ) {
    return this.escrow.resolveClaim(user, claimId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Huỷ yêu cầu hoàn đang mở" })
  cancel(@Param("id", id) claimId: number) {
    return this.escrow.cancelClaim(claimId);
  }
}
