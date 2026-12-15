import { Controller, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { NotificationsService } from "./notifications.service.js";

/** Chuông thông báo của admin, đối tác và nhân viên (mở cho mọi tài khoản quản lý, như `/admin/me/*`) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/me/notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: "30 thông báo mới nhất và số chưa đọc" })
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.mine(user.id);
  }

  @Post("read-all")
  @ApiOperation({ summary: "Đánh dấu tất cả đã đọc" })
  readAll(@CurrentUser() user: AuthUser) {
    return this.notifications.markRead(user.id, null);
  }

  @Post(":id/read")
  @ApiOperation({ summary: "Đánh dấu một thông báo đã đọc" })
  read(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(z.string().uuid())) id: string) {
    return this.notifications.markRead(user.id, id);
  }
}
