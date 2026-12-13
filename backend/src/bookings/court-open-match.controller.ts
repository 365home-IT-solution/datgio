import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtOpenMatchService,
  openMatchAdminQuery,
  openMatchBody,
  openMatchListQuery,
} from "./court-open-match.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** "Tìm bạn chơi" cho khách đã đăng nhập (chỉ hoạt động khi bật `FEATURE_OPEN_MATCH`) */
@ApiTags("court-open-matches")
@ApiBearerAuth()
@Kinds("customer")
@Controller("open-matches")
export class CourtOpenMatchCustomerController {
  constructor(private readonly matches: CourtOpenMatchService) {}

  @Get("status")
  @ApiOperation({ summary: "Tính năng Tìm bạn chơi đang bật hay tắt" })
  status() {
    return { enabled: this.matches.isEnabled() };
  }

  @Get()
  @ApiOperation({
    summary: "Kèo đang mở để ghép, bỏ kèo của tôi và kèo tôi đã tham gia",
    description: "Lọc theo sân (courtId), sân chơi (unitId), ngày và trình độ.",
  })
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodBody(openMatchListQuery)) query: z.infer<typeof openMatchListQuery>,
  ) {
    return this.matches.list(user.id, query);
  }

  @Post()
  @ApiBody(doc(openMatchBody))
  @ApiOperation({
    summary: "Mở kèo từ một đơn đã thanh toán của tôi",
    description: "Đơn phải của chính khách, đã xác nhận, còn lịch chơi sắp tới và chưa mở kèo.",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(openMatchBody)) body: z.infer<typeof openMatchBody>,
  ) {
    return this.matches.create(user.id, body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết kèo và danh sách người đã ghép" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.matches.get(id);
  }

  @Post(":id/join")
  @ApiOperation({ summary: "Vào kèo ngay, không cần chủ kèo duyệt" })
  join(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.matches.join(user.id, id);
  }

  @Post(":id/leave")
  @ApiOperation({ summary: "Rời kèo đã tham gia" })
  leave(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.matches.leave(user.id, id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Chủ kèo huỷ cả kèo" })
  cancel(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.matches.cancelByHost(user.id, id);
  }
}

/** Quản trị xem kèo của khách và huỷ khi cần can thiệp */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/open-matches")
export class CourtOpenMatchAdminController {
  constructor(private readonly matches: CourtOpenMatchService) {}

  @Get()
  @ApiOperation({
    summary: "Danh sách kèo, lọc theo trạng thái và sân, kèm số kèo theo trạng thái",
  })
  list(@Query(new ZodBody(openMatchAdminQuery)) query: z.infer<typeof openMatchAdminQuery>) {
    return this.matches.adminList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết kèo và người đã ghép" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.matches.adminGet(id);
  }

  @Post(":id/cancel")
  @ApiOperation({ summary: "Huỷ kèo đang mở hoặc đã đủ người" })
  cancel(@Param("id", new ZodBody(zId)) id: number) {
    return this.matches.adminCancel(id);
  }
}
