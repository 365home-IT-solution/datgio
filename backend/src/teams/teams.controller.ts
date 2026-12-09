import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  decideBody,
  inviteBody,
  messageBody,
  messagesQuery,
  respondBody,
  teamAdminQuery,
  teamBody,
  teamUpdateBody,
  TeamsService,
} from "./teams.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());
const zCode = new ZodBody(z.string().trim().length(8));

/** Xem trước nhóm từ mã mời, chưa cần đăng nhập (như `GET public/teams/{code}` của 365sport) */
@ApiTags("teams")
@Public()
@Controller("public/teams")
export class TeamsPublicController {
  constructor(private readonly teams: TeamsService) {}

  @Get(":code")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "Tên nhóm, trưởng nhóm và số thành viên; không lộ số điện thoại" })
  preview(@Param("code", zCode) code: string) {
    return this.teams.preview(code);
  }
}

/** Đội nhóm của khách: tạo nhóm, vào bằng mã hoặc lời mời, duyệt thành viên và chat nhóm */
@ApiTags("teams")
@ApiBearerAuth()
@Kinds("customer")
@Controller("teams")
export class TeamsCustomerController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @ApiOperation({ summary: "Tab Đội của bạn: nhóm tôi làm trưởng nhóm hoặc đã tham gia" })
  mine(@CurrentUser() user: AuthUser) {
    return this.teams.mine(user.id);
  }

  @Get("requests")
  @ApiOperation({ summary: "Tab Tham gia: yêu cầu xin vào nhóm tôi đã gửi, đang chờ duyệt" })
  requests(@CurrentUser() user: AuthUser) {
    return this.teams.pendingFor(user.id, "pending");
  }

  @Get("invitations")
  @ApiOperation({ summary: "Tab Lời mời: lời mời vào nhóm gửi cho tôi" })
  invitations(@CurrentUser() user: AuthUser) {
    return this.teams.pendingFor(user.id, "invited");
  }

  @Post()
  @ApiBody(doc(teamBody))
  @ApiOperation({ summary: "Tạo nhóm, người tạo là trưởng nhóm" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(teamBody)) body: z.infer<typeof teamBody>,
  ) {
    return this.teams.create(user.id, body);
  }

  @Get(":code")
  @ApiOperation({ summary: "Chi tiết nhóm, nội dung tuỳ vai trò" })
  get(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.get(code, user.id);
  }

  @Put(":code")
  @ApiBody(doc(teamUpdateBody))
  @ApiOperation({ summary: "Trưởng nhóm đổi tên hoặc mô tả" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(teamUpdateBody)) body: z.infer<typeof teamUpdateBody>,
  ) {
    return this.teams.update(code, user.id, body);
  }

  @Get(":code/share")
  @ApiOperation({ summary: "Mã nhóm và câu mời có sẵn để chia sẻ" })
  share(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.share(code, user.id);
  }

  @Post(":code/join")
  @ApiOperation({ summary: "Xin vào nhóm bằng mã; đang được mời thì vào luôn" })
  join(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.join(code, user.id);
  }

  @Delete(":code/join")
  @ApiOperation({ summary: "Rút lại yêu cầu đã gửi" })
  cancelRequest(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.cancelRequest(code, user.id);
  }

  @Post(":code/respond")
  @ApiBody(doc(respondBody))
  @ApiOperation({ summary: "Trả lời lời mời: accept hoặc decline" })
  respond(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(respondBody)) body: z.infer<typeof respondBody>,
  ) {
    return this.teams.respond(code, user.id, body.decision);
  }

  @Post(":code/invite")
  @ApiBody(doc(inviteBody))
  @ApiOperation({ summary: "Trưởng nhóm mời một khách theo số điện thoại" })
  invite(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(inviteBody)) body: z.infer<typeof inviteBody>,
  ) {
    return this.teams.invite(code, user.id, body.phone);
  }

  @Post(":code/members/:memberId/decide")
  @ApiBody(doc(decideBody))
  @ApiOperation({ summary: "Trưởng nhóm duyệt hoặc từ chối yêu cầu xin vào nhóm" })
  decide(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Param("memberId", zId) memberId: number,
    @Body(new ZodBody(decideBody)) body: z.infer<typeof decideBody>,
  ) {
    return this.teams.decide(code, user.id, memberId, body.decision);
  }

  @Delete(":code/members/:memberId")
  @ApiOperation({ summary: "Trưởng nhóm xoá thành viên, thu hồi lời mời hoặc bỏ yêu cầu" })
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Param("memberId", zId) memberId: number,
  ) {
    return this.teams.removeMember(code, user.id, memberId);
  }

  @Post(":code/leave")
  @ApiOperation({ summary: "Thành viên tự rời nhóm" })
  leave(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.leave(code, user.id);
  }

  @Post(":code/disband")
  @ApiOperation({ summary: "Trưởng nhóm giải tán nhóm" })
  disband(@CurrentUser() user: AuthUser, @Param("code", zCode) code: string) {
    return this.teams.disband(code, user.id);
  }

  @Get(":code/messages")
  @ApiOperation({
    summary: "Chat nhóm: tin cũ đến mới; afterId để hỏi lại tin mới, beforeId để xem tin cũ",
  })
  messages(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Query(new ZodBody(messagesQuery)) query: z.infer<typeof messagesQuery>,
  ) {
    return this.teams.messages(code, user.id, query);
  }

  @Post(":code/messages")
  @ApiBody(doc(messageBody))
  @ApiOperation({ summary: "Gửi tin nhắn vào nhóm" })
  send(
    @CurrentUser() user: AuthUser,
    @Param("code", zCode) code: string,
    @Body(new ZodBody(messageBody)) body: z.infer<typeof messageBody>,
  ) {
    return this.teams.send(code, user.id, body.body);
  }
}

/** Admin xem nhóm và thành viên để tra soát khi có khiếu nại; chỉ đọc, khách tự quản lý nhóm */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/teams")
export class TeamsAdminController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách nhóm, lọc theo trạng thái, tìm theo tên, mã, trưởng nhóm" })
  list(@Query(new ZodBody(teamAdminQuery)) query: z.infer<typeof teamAdminQuery>) {
    return this.teams.adminList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết nhóm kèm mọi thành viên và trạng thái" })
  get(@Param("id", zId) id: number) {
    return this.teams.adminGet(id);
  }
}
