import { Body, Controller, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { apiError } from "../common/errors.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { vietnamNow } from "./bookings.service.js";
import {
  adjustBody,
  CourtSettlementsService,
  generateBody,
  payBody,
  rateBody,
  settlementQuery,
} from "./court-settlements.service.js";

const summaryQuery = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Tháng phải dạng YYYY-MM.")
    .optional(),
});

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Đối soát hoa hồng theo tháng (admin): lập bảng, điều chỉnh, xác nhận đã thu, đặt tỉ lệ hoa hồng của đối tác */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-settlements")
export class CourtSettlementsAdminController {
  constructor(private readonly settlements: CourtSettlementsService) {}

  @Get()
  @ApiOperation({ summary: "Bảng đối soát: lọc theo tháng, trạng thái, đối tác" })
  list(@Query(new ZodBody(settlementQuery)) query: z.infer<typeof settlementQuery>) {
    return this.settlements.list(query);
  }

  @Get("summary")
  @ApiOperation({
    summary:
      "Hoa hồng từng đối tác trong một tháng (mặc định tháng này, số tạm tính) cho trang Tổng quan",
  })
  summary(@Query(new ZodBody(summaryQuery)) query: z.infer<typeof summaryQuery>) {
    return this.settlements.summary(query.month ?? vietnamNow().date.slice(0, 7));
  }

  @Get("partners")
  @ApiOperation({ summary: "Đối tác đã duyệt và tỉ lệ hoa hồng trong hợp đồng" })
  partners() {
    return this.settlements.partnerRates();
  }

  @Put("partners/:id/rate")
  @ApiBody(doc(rateBody))
  @ApiOperation({ summary: "Đặt tỉ lệ hoa hồng của đối tác (vd 10 hoặc 10%; trống là 0)" })
  setRate(
    @Param("id", new ZodBody(z.string().uuid())) id: string,
    @Body(new ZodBody(rateBody)) body: z.infer<typeof rateBody>,
  ) {
    return this.settlements.setPartnerRate(id, body.rate);
  }

  @Post("generate")
  @ApiBody(doc(generateBody))
  @ApiOperation({
    summary:
      "Lập hoặc tính lại đối soát một tháng đã kết thúc (bỏ trống đối tác = mọi đối tác đã duyệt)",
  })
  generate(
    @Body(new ZodBody(generateBody)) body: z.infer<typeof generateBody>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settlements.generateMany(body.month, body.partnerId, user.id);
  }

  @Put(":id")
  @ApiBody(doc(adjustBody))
  @ApiOperation({ summary: "Điều chỉnh tay (+/-) cho bảng chờ thu" })
  adjust(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(adjustBody)) body: z.infer<typeof adjustBody>,
  ) {
    return this.settlements.adjust(id, body);
  }

  @Post(":id/pay")
  @ApiBody(doc(payBody))
  @ApiOperation({ summary: "Ghi nhận đã thu hoa hồng" })
  pay(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(payBody)) body: z.infer<typeof payBody>,
  ) {
    return this.settlements.markPaid(id, body);
  }
}

/** Đối tác chỉ xem bảng đối soát của chính mình */
@ApiTags("partner")
@ApiBearerAuth()
@Kinds("partner")
@Controller("partner/settlements")
export class CourtSettlementsPartnerController {
  constructor(private readonly settlements: CourtSettlementsService) {}

  @Get()
  @ApiOperation({ summary: "Bảng đối soát hoa hồng của tôi" })
  mine(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(settlementQuery)) query: z.infer<typeof settlementQuery>,
  ) {
    if (!user.partnerId) {
      throw apiError(403, "no_partner", "Tài khoản chưa gắn với đối tác nào.");
    }
    return this.settlements.list(query, user.partnerId);
  }
}
