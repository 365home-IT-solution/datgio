import { Body, Controller, Get, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { ReferralService, referralListQuery, referralSettingsBody } from "./referral.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

/** Giới thiệu bạn bè của khách: mã của tôi, số bạn đã giới thiệu, mức thưởng */
@ApiTags("court-referral")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-referral")
export class ReferralCustomerController {
  constructor(private readonly referral: ReferralService) {}

  @Get()
  @ApiOperation({ summary: "Mã giới thiệu của tôi và kết quả giới thiệu" })
  mine(@CurrentUser() user: AuthUser) {
    return this.referral.mine(user.id);
  }
}

/** Cấu hình chương trình và danh sách người được giới thiệu (admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/referrals")
export class ReferralAdminController {
  constructor(private readonly referral: ReferralService) {}

  @Get()
  @ApiOperation({ summary: "Người được giới thiệu, lọc theo trạng thái" })
  list(@Query(new ZodBody(referralListQuery)) query: z.infer<typeof referralListQuery>) {
    return this.referral.adminList(query);
  }

  @Get("settings")
  @ApiOperation({ summary: "Cấu hình chương trình giới thiệu" })
  settings() {
    return this.referral.settings();
  }

  @Put("settings")
  @ApiBody({
    schema: z.toJSONSchema(referralSettingsBody, { io: "input" }) as BodySchema,
  })
  @ApiOperation({ summary: "Bật tắt và đặt mức thưởng giới thiệu" })
  save(@Body(new ZodBody(referralSettingsBody)) body: z.infer<typeof referralSettingsBody>) {
    return this.referral.saveSettings(body);
  }
}
