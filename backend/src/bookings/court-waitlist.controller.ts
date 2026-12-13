import { Body, Controller, Delete, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { CourtWaitlistService, waitlistBody } from "./court-waitlist.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

/** Danh sách chờ "báo khi có chỗ trống" của khách đăng nhập (như `WaitlistController` của 365sport) */
@ApiTags("court-waitlist")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-waitlist")
export class CourtWaitlistController {
  constructor(private readonly waitlist: CourtWaitlistService) {}

  @Get()
  @ApiOperation({ summary: "Đăng ký chờ của tôi (chưa được báo), mới nhất trước" })
  list(@CurrentUser() user: AuthUser) {
    return this.waitlist.list(user.id);
  }

  @Post()
  @ApiBody({ schema: z.toJSONSchema(waitlistBody, { io: "input" }) as BodySchema })
  @ApiOperation({
    summary: "Đăng ký báo khi một khung giờ đã kín có chỗ trống",
    description: "Đã đăng ký khung này rồi thì trả 409.",
  })
  register(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(waitlistBody)) body: z.infer<typeof waitlistBody>,
  ) {
    return this.waitlist.register(user.id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Huỷ đăng ký báo chỗ trống" })
  remove(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.waitlist.remove(user.id, id);
  }
}
