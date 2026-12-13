import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  adminSkillBody,
  adminSkillCreateBody,
  PlayerSkillService,
  selfSkillBody,
  skillAdminQuery,
} from "./player-skill.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const sportParam = new ZodBody(z.string().trim().min(1).max(100));

/** Trình độ người chơi của chính khách: tự khai theo từng môn, xin nhân viên đánh giá lại, xem lịch sử */
@ApiTags("player-skills")
@ApiBearerAuth()
@Kinds("customer")
@Controller("player-skills")
export class PlayerSkillCustomerController {
  constructor(private readonly skills: PlayerSkillService) {}

  @Get()
  @ApiOperation({ summary: "Trình độ của tôi, thang trình độ và danh sách môn hợp lệ" })
  mine(@CurrentUser() user: AuthUser) {
    return this.skills.mine(user.id);
  }

  @Get("history")
  @ApiOperation({ summary: "Lịch sử đổi trình độ của tôi, mới nhất trước" })
  history(@CurrentUser() user: AuthUser) {
    return this.skills.history(user.id);
  }

  @Put(":sport")
  @ApiBody(doc(selfSkillBody))
  @ApiOperation({
    summary: "Tự khai trình độ một môn ('general' là trình độ chung)",
    description: "Trình độ đã được nhân viên xác nhận thì trả 422 `skill_level_locked`.",
  })
  declare(
    @CurrentUser() user: AuthUser,
    @Param("sport", sportParam) sport: string,
    @Body(new ZodBody(selfSkillBody)) body: z.infer<typeof selfSkillBody>,
  ) {
    return this.skills.declare(user.id, sport, body);
  }

  @Delete(":sport")
  @ApiOperation({ summary: "Bỏ trình độ tự khai của một môn" })
  remove(@CurrentUser() user: AuthUser, @Param("sport", sportParam) sport: string) {
    return this.skills.remove(user.id, sport);
  }

  @Post(":sport/request-assessment")
  @ApiOperation({ summary: "Xin nhân viên sân đánh giá hoặc xác nhận lại trình độ" })
  request(@CurrentUser() user: AuthUser, @Param("sport", sportParam) sport: string) {
    return this.skills.requestAssessment(user.id, sport);
  }
}

/** Nhân viên sân xem trình độ khách tự khai, đánh giá và xác nhận, sửa, xoá, xem lịch sử */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/player-skills")
export class PlayerSkillAdminController {
  constructor(private readonly skills: PlayerSkillService) {}

  @Get()
  @ApiOperation({
    summary: "Trình độ của khách, lọc theo từ khoá, môn, trình độ, nguồn, đang xin đánh giá",
    description: "Khách đang xin đánh giá lại được xếp lên đầu.",
  })
  list(@Query(new ZodBody(skillAdminQuery)) query: z.infer<typeof skillAdminQuery>) {
    return this.skills.adminList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một trình độ" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.skills.adminGet(id);
  }

  @Get(":id/history")
  @ApiOperation({ summary: "Lịch sử đổi trình độ của khách ở môn này" })
  history(@Param("id", new ZodBody(zId)) id: number) {
    return this.skills.adminHistory(id);
  }

  @Post()
  @ApiBody(doc(adminSkillCreateBody))
  @ApiOperation({ summary: "Đánh giá và xác nhận trình độ cho khách" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(adminSkillCreateBody)) body: z.infer<typeof adminSkillCreateBody>,
  ) {
    return this.skills.adminCreate(user.id, body);
  }

  @Put(":id")
  @ApiBody(doc(adminSkillBody))
  @ApiOperation({ summary: "Sửa và xác nhận trình độ" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(adminSkillBody)) body: z.infer<typeof adminSkillBody>,
  ) {
    return this.skills.adminUpdate(user.id, id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá trình độ" })
  remove(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.skills.adminRemove(user.id, id);
  }
}
