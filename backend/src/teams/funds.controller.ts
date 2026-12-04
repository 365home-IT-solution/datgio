import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { memoryStorage } from "multer";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  contributionBody,
  fundAdminQuery,
  fundBody,
  fundDecideContributionBody,
  fundDecideMemberBody,
  fundMessageBody,
  fundMessagesQuery,
  FundsService,
} from "./funds.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());
const zCode = new ZodBody(z.string().trim().length(8));

const upload = FileInterceptor("file", {
  storage: memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1, fields: 4 },
});

/** Quỹ nhóm góp tiền đặt sân của khách (như `BookingFundController` của 365sport) */
@ApiTags("funds")
@ApiBearerAuth()
@Kinds("customer")
@Controller("funds")
export class FundsCustomerController {
  constructor(private readonly funds: FundsService) {}

  @Get()
  @ApiOperation({ summary: "Quỹ tôi làm trưởng nhóm và quỹ tôi đã tham gia" })
  mine(@CurrentUser() user: AuthUser) {
    return this.funds.mine(user.id);
  }

  @Post()
  @ApiBody(doc(fundBody))
  @ApiOperation({
    summary: "Tạo quỹ, người tạo là trưởng nhóm; có thể gắn với một đội để cả đội vào quỹ",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(fundBody)) body: z.infer<typeof fundBody>,
  ) {
    return this.funds.create(user.id, body);
  }

  @Get(":code")
  @ApiOperation({
    summary:
      "Chi tiết quỹ; tài khoản nhận tiền, QR và khoản góp chỉ hiện cho trưởng nhóm và thành viên đã duyệt",
  })
  get(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.funds.get(code, user.id);
  }

  @Post(":code/join")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Xin tham gia quỹ bằng mã, chờ trưởng nhóm duyệt" })
  join(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.funds.join(code, user.id);
  }

  @Post(":code/members/:memberId/decide")
  @ApiBody(doc(fundDecideMemberBody))
  @ApiOperation({ summary: "Trưởng nhóm duyệt hoặc từ chối thành viên" })
  decideMember(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Param("memberId", zId) memberId: number,
    @Body(new ZodBody(fundDecideMemberBody)) body: z.infer<typeof fundDecideMemberBody>,
  ) {
    return this.funds.decideMember(code, user.id, memberId, body.decision);
  }

  @Post(":code/contributions")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(upload)
  @ApiOperation({
    summary: "Thành viên gửi biên lai góp quỹ (số tiền + ảnh JPG, PNG, WebP tối đa 8 MB)",
  })
  contribute(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(contributionBody)) body: z.infer<typeof contributionBody>,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.funds.contribute(code, user.id, body, file);
  }

  @Post(":code/contributions/:id/decide")
  @ApiBody(doc(fundDecideContributionBody))
  @ApiOperation({ summary: "Trưởng nhóm xác nhận hoặc từ chối khoản góp" })
  decideContribution(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Param("id", zId) id: number,
    @Body(new ZodBody(fundDecideContributionBody)) body: z.infer<typeof fundDecideContributionBody>,
  ) {
    return this.funds.decideContribution(code, user.id, id, body.decision);
  }

  @Get(":code/contributions/:id/receipt")
  @ApiOperation({ summary: "Xem ảnh biên lai (chỉ trưởng nhóm và người góp)" })
  async receipt(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Param("id", zId) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, mime } = await this.funds.receipt(code, user.id, id);
    res.set({ "Content-Type": mime, "Cache-Control": "private, no-store" });
    return new StreamableFile(buffer);
  }

  @Post(":code/close")
  @ApiOperation({ summary: "Trưởng nhóm đóng quỹ" })
  close(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.funds.close(code, user.id);
  }

  @Get(":code/messages")
  @ApiOperation({ summary: "Chat quỹ: lịch sử, hoặc tin mới hơn `afterId` để hỏi lại" })
  messages(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Query(new ZodBody(fundMessagesQuery)) query: z.infer<typeof fundMessagesQuery>,
  ) {
    return this.funds.messages(code, user.id, query);
  }

  @Post(":code/messages")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiBody(doc(fundMessageBody))
  @ApiOperation({ summary: "Gửi tin nhắn vào quỹ" })
  send(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(fundMessageBody)) body: z.infer<typeof fundMessageBody>,
  ) {
    return this.funds.send(code, user.id, body.body);
  }
}

/** Quỹ nhóm cho admin: chỉ xem để tra soát khi có khiếu nại (như BookingFundResource) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/funds")
export class FundsAdminController {
  constructor(private readonly funds: FundsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách quỹ, lọc theo trạng thái và tìm theo tên, mã, trưởng nhóm" })
  list(@Query(new ZodBody(fundAdminQuery)) query: z.infer<typeof fundAdminQuery>) {
    return this.funds.adminList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết quỹ: thành viên và các khoản góp" })
  get(@Param("id", zId) id: number) {
    return this.funds.adminGet(id);
  }
}
