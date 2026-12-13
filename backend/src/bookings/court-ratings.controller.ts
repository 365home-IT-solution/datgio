import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  CourtRatingsService,
  moderateBody,
  ratingAdminQuery,
  ratingBody,
  ratingPageQuery,
  replyBody,
} from "./court-ratings.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Đánh giá công khai của chi nhánh (không cần đăng nhập) */
@ApiTags("court-ratings")
@Controller("courts")
export class CourtRatingsPublicController {
  constructor(private readonly ratings: CourtRatingsService) {}

  @Public()
  @Get(":id/ratings")
  @ApiOperation({ summary: "Điểm trung bình, phân bố sao và đánh giá đang hiển thị của chi nhánh" })
  list(
    @Param("id", new ZodBody(zId)) id: number,
    @Query(new ZodBody(ratingPageQuery)) query: z.infer<typeof ratingPageQuery>,
  ) {
    return this.ratings.list(id, query.page);
  }
}

/** Khách đã đăng nhập đánh giá chi nhánh và quản lý danh sách yêu thích */
@ApiTags("court-ratings")
@ApiBearerAuth()
@Kinds("customer")
@Controller()
export class CourtRatingsCustomerController {
  constructor(private readonly ratings: CourtRatingsService) {}

  @Get("court-ratings/:courtId/mine")
  @ApiOperation({ summary: "Đánh giá của tôi tại chi nhánh (null nếu chưa đánh giá)" })
  mine(@CurrentUser() user: AuthUser, @Param("courtId", new ZodBody(zId)) courtId: number) {
    return this.ratings.mine(user.id, courtId);
  }

  @Put("court-ratings/:courtId")
  @ApiBody(doc(ratingBody))
  @ApiOperation({
    summary: "Đánh giá chi nhánh (tạo hoặc sửa)",
    description: "Chỉ khách có đơn đã thanh toán tại chi nhánh này; thiếu đơn trả 403.",
  })
  save(
    @CurrentUser() user: AuthUser,
    @Param("courtId", new ZodBody(zId)) courtId: number,
    @Body(new ZodBody(ratingBody)) body: z.infer<typeof ratingBody>,
  ) {
    return this.ratings.save(user.id, courtId, body);
  }

  @Delete("court-ratings/:courtId")
  @ApiOperation({ summary: "Xoá đánh giá của tôi" })
  remove(@CurrentUser() user: AuthUser, @Param("courtId", new ZodBody(zId)) courtId: number) {
    return this.ratings.remove(user.id, courtId);
  }

  @Get("court-wishlist")
  @ApiOperation({ summary: "Chi nhánh đã lưu yêu thích, mới nhất trước" })
  wishlist(@CurrentUser() user: AuthUser) {
    return this.ratings.wishlist(user.id);
  }

  @Get("court-wishlist/ids")
  @ApiOperation({ summary: "Mã các chi nhánh đã yêu thích" })
  async wishlistIds(@CurrentUser() user: AuthUser) {
    return { ids: await this.ratings.wishlistedIds(user.id) };
  }

  @Post("court-wishlist/:courtId/toggle")
  @ApiOperation({ summary: "Bật hoặc bỏ yêu thích một chi nhánh" })
  toggle(@CurrentUser() user: AuthUser, @Param("courtId", new ZodBody(zId)) courtId: number) {
    return this.ratings.toggleWishlist(user.id, courtId);
  }
}

/** Kiểm duyệt đánh giá (admin): trả lời công khai, ẩn hoặc hiện lại, xoá */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-ratings")
export class CourtRatingsAdminController {
  constructor(private readonly ratings: CourtRatingsService) {}

  @Get()
  @ApiOperation({ summary: "Đánh giá của khách, lọc theo sân, sao, ẩn, đã trả lời, từ khoá" })
  list(@Query(new ZodBody(ratingAdminQuery)) query: z.infer<typeof ratingAdminQuery>) {
    return this.ratings.adminList(query);
  }

  @Delete(":id/reply")
  @ApiOperation({ summary: "Gỡ phản hồi đã đăng" })
  removeReply(@Param("id", new ZodBody(zId)) id: number) {
    return this.ratings.removeReply(id);
  }

  @Post(":id/reply")
  @ApiBody(doc(replyBody))
  @ApiOperation({ summary: "Trả lời công khai; gửi rỗng để gỡ phản hồi cũ" })
  reply(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(replyBody)) body: z.infer<typeof replyBody>,
  ) {
    return this.ratings.reply(id, user.id, body);
  }

  @Post(":id/moderate")
  @ApiBody(doc(moderateBody))
  @ApiOperation({ summary: "Ẩn hoặc hiện đánh giá (ẩn thì không tính vào điểm trung bình)" })
  moderate(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(moderateBody)) body: z.infer<typeof moderateBody>,
  ) {
    return this.ratings.moderate(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá đánh giá" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.ratings.adminRemove(id);
  }
}
