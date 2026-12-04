import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  decideRegistrationBody,
  matchBody,
  registerBody,
  registrationQuery,
  tournamentAdminQuery,
  tournamentBody,
  tournamentPublicQuery,
  TournamentsService,
} from "./tournaments.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());
const zCode = new ZodBody(z.string().trim().length(8));

/** Giải đấu công khai: danh sách và chi tiết kèm đội, lịch trận và bảng xếp hạng */
@ApiTags("tournaments")
@Public()
@Controller("tournaments")
export class TournamentsPublicController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  @ApiOperation({ summary: "Giải đang mở, đang diễn ra hoặc đã kết thúc; giải mở đăng ký lên đầu" })
  list(@Query(new ZodBody(tournamentPublicQuery)) query: z.infer<typeof tournamentPublicQuery>) {
    return this.tournaments.publicList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết giải: đội đã duyệt, các trận và bảng xếp hạng" })
  get(@Param("id", zId) id: number) {
    return this.tournaments.publicGet(id);
  }
}

/** Trưởng nhóm đăng ký đội vào giải, rút đăng ký và xem các đăng ký của mình */
@ApiTags("tournaments")
@ApiBearerAuth()
@Kinds("customer")
@Controller()
export class TournamentsCustomerController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Post("tournaments/:id/register")
  @ApiBody(doc(registerBody))
  @ApiOperation({ summary: "Đăng ký đội (trưởng nhóm) vào giải, chờ ban tổ chức duyệt" })
  register(
    @CurrentUser() user: AuthUser,
    @Param("id", zId) id: number,
    @Body(new ZodBody(registerBody)) body: z.infer<typeof registerBody>,
  ) {
    return this.tournaments.register(id, user.id, body.teamCode);
  }

  @Delete("tournaments/:id/register/:teamCode")
  @ApiOperation({ summary: "Rút đăng ký khi còn chờ duyệt" })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param("id", zId) id: number,
    @Param("teamCode", zCode) teamCode: string,
  ) {
    return this.tournaments.cancel(id, user.id, teamCode);
  }

  @Get("my-tournaments")
  @ApiOperation({ summary: "Đăng ký giải của các nhóm tôi làm trưởng nhóm" })
  mine(@CurrentUser() user: AuthUser) {
    return this.tournaments.mine(user.id);
  }
}

/** Quản lý giải đấu: giải, duyệt đội đăng ký (kèm thu lệ phí), xếp trận và nhập tỉ số; chỉ admin */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/tournaments")
export class TournamentsAdminController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách giải, lọc theo trạng thái, tìm theo tên" })
  list(@Query(new ZodBody(tournamentAdminQuery)) query: z.infer<typeof tournamentAdminQuery>) {
    return this.tournaments.adminList(query);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết giải kèm bảng xếp hạng" })
  get(@Param("id", zId) id: number) {
    return this.tournaments.adminGet(id);
  }

  @Post()
  @ApiBody(doc(tournamentBody))
  @ApiOperation({ summary: "Tạo giải" })
  create(@Body(new ZodBody(tournamentBody)) body: z.infer<typeof tournamentBody>) {
    return this.tournaments.save(null, body);
  }

  @Put(":id")
  @ApiBody(doc(tournamentBody))
  @ApiOperation({ summary: "Sửa giải" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(tournamentBody)) body: z.infer<typeof tournamentBody>,
  ) {
    return this.tournaments.save(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá giải chưa có đội được duyệt và chưa có trận" })
  remove(@Param("id", zId) id: number) {
    return this.tournaments.remove(id);
  }

  @Get(":id/registrations")
  @ApiOperation({ summary: "Các đội đăng ký giải, lọc theo trạng thái" })
  registrations(
    @Param("id", zId) id: number,
    @Query(new ZodBody(registrationQuery)) query: z.infer<typeof registrationQuery>,
  ) {
    return this.tournaments.registrations(id, query.status);
  }

  @Post(":id/registrations/:registrationId/decide")
  @ApiBody(doc(decideRegistrationBody))
  @ApiOperation({ summary: "Duyệt hoặc từ chối đội, ghi nhận đã thu lệ phí" })
  decide(
    @Param("id", zId) id: number,
    @Param("registrationId", zId) registrationId: number,
    @Body(new ZodBody(decideRegistrationBody)) body: z.infer<typeof decideRegistrationBody>,
  ) {
    return this.tournaments.decide(id, registrationId, body);
  }

  @Get(":id/matches")
  @ApiOperation({ summary: "Các trận của giải" })
  matches(@Param("id", zId) id: number) {
    return this.tournaments.matches(id);
  }

  @Post(":id/matches")
  @ApiBody(doc(matchBody))
  @ApiOperation({ summary: "Thêm trận (hai đội đã duyệt), có thể kèm tỉ số" })
  createMatch(
    @Param("id", zId) id: number,
    @Body(new ZodBody(matchBody)) body: z.infer<typeof matchBody>,
  ) {
    return this.tournaments.saveMatch(id, null, body);
  }

  @Put(":id/matches/:matchId")
  @ApiBody(doc(matchBody))
  @ApiOperation({ summary: "Sửa trận hoặc nhập tỉ số" })
  updateMatch(
    @Param("id", zId) id: number,
    @Param("matchId", zId) matchId: number,
    @Body(new ZodBody(matchBody)) body: z.infer<typeof matchBody>,
  ) {
    return this.tournaments.saveMatch(id, matchId, body);
  }

  @Delete(":id/matches/:matchId")
  @ApiOperation({ summary: "Xoá trận" })
  removeMatch(@Param("id", zId) id: number, @Param("matchId", zId) matchId: number) {
    return this.tournaments.removeMatch(id, matchId);
  }
}
