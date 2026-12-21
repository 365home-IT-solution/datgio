import { Body, Controller, Delete, Get, Param, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { PayosService, payosSetupBody } from "./payos.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const partnerOf = (user: AuthUser) => {
  if (!user.partnerId) {
    throw apiError(403, "partner_required", "Tài khoản chưa thuộc đối tác nào.");
  }
  return user.partnerId;
};

/** Đối tác tự thiết lập khoá PayOS riêng (như trang Thiết lập thanh toán của 365sport); khoá bí mật không bao giờ trả lại */
@ApiTags("partner")
@ApiBearerAuth()
@Kinds("partner")
@Controller("partner/payos")
export class PartnerPayosController {
  constructor(private readonly payos: PayosService) {}

  @Get()
  @ApiOperation({ summary: "Trạng thái khoá PayOS của tôi (chỉ gợi ý 4 ký tự cuối Client ID)" })
  mine(@CurrentUser() user: AuthUser) {
    return this.payos.setupOf(partnerOf(user));
  }

  @Put()
  @ApiBody({ schema: z.toJSONSchema(payosSetupBody, { io: "input" }) as BodySchema })
  @ApiOperation({
    summary: "Lưu khoá PayOS riêng",
    description: "Để trống một khoá thì giữ khoá cũ. Lần đầu phải nhập đủ ba khoá.",
  })
  save(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(payosSetupBody)) body: z.infer<typeof payosSetupBody>,
  ) {
    return this.payos.saveSetup(partnerOf(user), body);
  }

  @Delete()
  @ApiOperation({ summary: "Xoá khoá PayOS riêng (quay về khoá chung của nền tảng nếu có)" })
  remove(@CurrentUser() user: AuthUser) {
    return this.payos.removeSetup(partnerOf(user));
  }
}

const partnerParam = new ZodBody(z.string().uuid());

/** Admin xem và sửa khoá PayOS riêng của một đối tác (như PartnerResource của 365sport); khoá bí mật không bao giờ trả lại */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/partner-profiles/:id/payos")
export class AdminPartnerPayosController {
  constructor(private readonly payos: PayosService) {}

  @Get()
  @ApiOperation({ summary: "Trạng thái khoá PayOS của đối tác và lần nhận tiền gần nhất" })
  get(@Param("id", partnerParam) id: string) {
    return this.payos.adminSetupOf(id);
  }

  @Put()
  @ApiBody({ schema: z.toJSONSchema(payosSetupBody, { io: "input" }) as BodySchema })
  @ApiOperation({ summary: "Lưu khoá PayOS riêng cho đối tác (để trống một khoá thì giữ khoá cũ)" })
  async save(
    @Param("id", partnerParam) id: string,
    @Body(new ZodBody(payosSetupBody)) body: z.infer<typeof payosSetupBody>,
  ) {
    await this.payos.adminSetupOf(id);
    await this.payos.saveSetup(id, body);
    return this.payos.adminSetupOf(id);
  }

  @Delete()
  @ApiOperation({ summary: "Xoá khoá PayOS riêng của đối tác (quay về khoá chung nếu có)" })
  async remove(@Param("id", partnerParam) id: string) {
    await this.payos.adminSetupOf(id);
    await this.payos.removeSetup(id);
    return this.payos.adminSetupOf(id);
  }
}
