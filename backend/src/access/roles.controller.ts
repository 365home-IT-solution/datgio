import { Body, Controller, Delete, Get, Param, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { RolesService, roleBody, userRolesBody } from "./roles.service.js";

/** Vai trò, quyền và gán vai trò cho nhân viên (quyền theo mô-đun `role`) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin")
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get("me/permissions")
  @ApiOperation({ summary: "Quyền của tôi (full = toàn quyền), để ẩn menu và nút" })
  me(@CurrentUser() user: AuthUser) {
    return this.roles.me(user);
  }

  @Get("roles/catalog")
  @ApiOperation({ summary: "Danh mục mô-đun và hành động để tick quyền" })
  catalog() {
    return this.roles.catalog();
  }

  @Get("roles")
  @ApiOperation({ summary: "Danh sách vai trò kèm quyền" })
  list() {
    return this.roles.list();
  }

  @Post("roles")
  @ApiOperation({ summary: "Tạo vai trò" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(roleBody)) body: z.infer<typeof roleBody>,
  ) {
    return this.roles.create(user, body);
  }

  @Put("roles/:id")
  @ApiOperation({ summary: "Sửa tên và quyền của vai trò" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(roleBody)) body: z.infer<typeof roleBody>,
  ) {
    return this.roles.update(user, id, body);
  }

  @Delete("roles/:id")
  @ApiOperation({ summary: "Xoá vai trò" })
  remove(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.roles.remove(user, id);
  }

  @Get("staff-users")
  @ApiOperation({ summary: "Nhân viên kèm vai trò" })
  staff() {
    return this.roles.staff();
  }

  @Put("staff-users/:id/roles")
  @ApiOperation({ summary: "Gán vai trò cho nhân viên (thay toàn bộ)" })
  setRoles(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodBody(userRolesBody)) body: z.infer<typeof userRolesBody>,
  ) {
    return this.roles.setUserRoles(user, id, body.roles);
  }
}
