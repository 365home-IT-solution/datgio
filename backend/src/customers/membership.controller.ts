import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { LoyaltyService } from "./loyalty.service.js";
import { MembershipService } from "./membership.service.js";
import { pointsAdjustBody, redeemBody, tierAssignBody, tierBody } from "./membership.schemas.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const zCustomerId = z.string().uuid("Mã khách hàng không hợp lệ.");
const zTierId = z.coerce.number().int().positive();

/** Hạng thành viên (chỉ admin): danh sách, thêm, sửa, xoá */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/membership-tiers")
export class MembershipTiersAdminController {
  constructor(private readonly membership: MembershipService) {}

  @Get()
  @ApiOperation({ summary: "Các hạng thành viên kèm số khách đang giữ hạng" })
  list() {
    return this.membership.list();
  }

  @Post()
  @ApiBody(doc(tierBody))
  @ApiOperation({ summary: "Thêm hạng thành viên" })
  create(@Body(new ZodBody(tierBody)) body: z.infer<typeof tierBody>) {
    return this.membership.save(null, body);
  }

  @Put(":id")
  @ApiBody(doc(tierBody))
  @ApiOperation({ summary: "Sửa hạng thành viên" })
  update(
    @Param("id", new ZodBody(zTierId)) id: number,
    @Body(new ZodBody(tierBody)) body: z.infer<typeof tierBody>,
  ) {
    return this.membership.save(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá hạng (chỉ khi không còn khách giữ hạng này)" })
  remove(@Param("id", new ZodBody(zTierId)) id: number) {
    return this.membership.remove(id);
  }
}

/** Hạng và điểm của một khách (admin): gán hạng tay, chỉnh điểm, xem nhật ký */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/customer-accounts/:id")
export class CustomerLoyaltyAdminController {
  constructor(
    private readonly membership: MembershipService,
    private readonly loyalty: LoyaltyService,
  ) {}

  @Patch("tier")
  @ApiBody(doc(tierAssignBody))
  @ApiOperation({ summary: "Gán hạng thành viên cho khách (ghi nhật ký, phát mã của hạng)" })
  assignTier(
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Body(new ZodBody(tierAssignBody)) body: z.infer<typeof tierAssignBody>,
  ) {
    return this.membership.assignManually(id, body.tierId);
  }

  @Post("points")
  @ApiBody(doc(pointsAdjustBody))
  @ApiOperation({ summary: "Cộng hoặc trừ điểm thưởng của khách" })
  adjustPoints(
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Body(new ZodBody(pointsAdjustBody)) body: z.infer<typeof pointsAdjustBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.loyalty.adjust(id, body.points, body.note, user.id);
  }

  @Get("loyalty")
  @ApiOperation({ summary: "Số điểm, giao dịch điểm và nhật ký đổi hạng của khách" })
  async history(@Param("id", new ZodBody(zCustomerId)) id: string) {
    const [wallet, tierLogs] = await Promise.all([
      this.loyalty.wallet(id),
      this.membership.logs(id),
    ]);
    return { ...wallet, tierLogs };
  }
}

/** Điểm thưởng của khách (như WalletController của 365sport): xem số dư và đổi điểm lấy mã giảm giá */
@ApiTags("court-points")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-my-points")
export class CustomerLoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  @ApiOperation({ summary: "Điểm của tôi, quy tắc tích điểm và các giao dịch gần đây" })
  wallet(@CurrentUser() user: AuthUser) {
    return this.loyalty.wallet(user.id);
  }

  @Post("redeem")
  @ApiBody(doc(redeemBody))
  @ApiOperation({ summary: "Đổi điểm lấy mã giảm giá riêng, dùng một lần" })
  redeem(
    @Body(new ZodBody(redeemBody)) body: z.infer<typeof redeemBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.loyalty.redeem(user.id, body.points);
  }
}
