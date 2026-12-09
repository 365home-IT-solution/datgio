import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { z } from "zod";
import {
  commentPatch,
  InsightsService,
  listQuery,
  provincePatch,
  replyBody,
} from "./insights.service.js";

type Q = z.infer<typeof listQuery>;
const q = () => new ZodBody(listQuery);
const idPipe = () => new ZodBody(zId);

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/waitlists")
export class WaitlistsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Khách đang chờ khung giờ (filter: waiting | notified)" })
  list(@Query(q()) query: Q) {
    return this.insights.waitlists(query);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/wishlists")
export class WishlistsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Sân khách đã yêu thích kèm top sân được yêu thích" })
  list(@Query(q()) query: Q) {
    return this.insights.wishlists(query);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/guest-customers")
export class GuestCustomersController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Khách vãng lai theo thiết bị" })
  list(@Query(q()) query: Q) {
    return this.insights.guests(query);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/booking-notifications")
export class BookingNotificationsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Thông báo đặt sân đã gửi vào ứng dụng (filter: loại thông báo)" })
  list(@Query(q()) query: Q) {
    return this.insights.notifications(query);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/comments")
export class CommentsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Bình luận kèm phản hồi (filter: hidden | visible)" })
  list(@Query(q()) query: Q) {
    return this.insights.comments(query);
  }

  @Put(":id")
  @ApiOperation({ summary: "Ẩn, hiện hoặc ghim bình luận" })
  patch(
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(commentPatch)) body: z.infer<typeof commentPatch>,
  ) {
    return this.insights.patchComment(id, body);
  }

  @Post(":id/replies")
  @ApiOperation({ summary: "Trả lời bình luận" })
  reply(
    @CurrentUser() user: AuthUser,
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(replyBody)) body: z.infer<typeof replyBody>,
  ) {
    return this.insights.replyComment(user.id, id, body);
  }

  @Delete("replies/:id")
  @ApiOperation({ summary: "Xoá phản hồi" })
  removeReply(@Param("id", idPipe()) id: number) {
    return this.insights.removeReply(id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá bình luận" })
  remove(@Param("id", idPipe()) id: number) {
    return this.insights.removeComment(id);
  }
}

@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/provinces")
export class ProvincesController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  @ApiOperation({ summary: "Tỉnh thành kèm số phường xã" })
  list(@Query(q()) query: Q) {
    return this.insights.provinces(query);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa tên, ảnh, toạ độ, mã vùng của tỉnh thành" })
  save(
    @Param("id", idPipe()) id: number,
    @Body(new ZodBody(provincePatch)) body: z.infer<typeof provincePatch>,
  ) {
    return this.insights.saveProvince(id, body);
  }
}
