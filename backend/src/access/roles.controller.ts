import { Body, Controller, Delete, Get, Param, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { scopeBody } from "./court-scope.service.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import {
  RolesService,
  roleBody,
  staffCreateBody,
  staffUpdateBody,
  userRolesBody,
} from "./roles.service.js";

/** Vai trò, quyền và gán vai trò cho nhân viên (quyền theo mô-đun `role`) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin")
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Kinds("admin", "partner")
  @Get("me/permissions")
  @ApiOperation({ summary: "Quyền của tôi (full = toàn quyền), để ẩn menu và nút" })
  me(@CurrentUser() user: AuthUser) {
    return this.roles.me(user);
  }

  @Get("roles/catalog")
  @ApiOperation({ summary: "Danh mục mô-đun và hành động để tick quyền" })
  catalog(@CurrentUser() user: AuthUser) {
    return this.roles.catalog(user);
  }

  @Get("roles")
  @ApiOperation({ summary: "Danh sách vai trò kèm quyền" })
  list(@CurrentUser() user: AuthUser) {
    return this.roles.list(user);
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
  staff(@CurrentUser() user: AuthUser) {
    return this.roles.staff(user);
  }

  @Post("staff-users")
  @ApiOperation({ summary: "Tạo tài khoản nhân viên" })
  createStaff(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(staffCreateBody)) body: z.infer<typeof staffCreateBody>,
  ) {
    return this.roles.createStaff(user, body);
  }

  @Put("staff-users/:id")
  @ApiOperation({ summary: "Sửa tài khoản nhân viên" })
  updateStaff(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodBody(staffUpdateBody)) body: z.infer<typeof staffUpdateBody>,
  ) {
    return this.roles.updateStaff(user, id, body);
  }

  @Put("staff-users/:id/suspended")
  @ApiOperation({ summary: "Tạm ngưng hoặc mở lại tài khoản nhân viên" })
  suspend(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodBody(z.object({ suspended: z.boolean() }))) body: { suspended: boolean },
  ) {
    return this.roles.setSuspended(user, id, body.suspended);
  }

  @Delete("staff-users/:id")
  @ApiOperation({ summary: "Xoá tài khoản nhân viên" })
  removeStaff(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.roles.removeStaff(user, id);
  }

  @Get("staff-users/:id/scope")
  @ApiOperation({ summary: "Phạm vi dữ liệu của nhân viên: cơ sở được xem, chỉ xem đơn của mình" })
  scope(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.roles.scopes.view(id, user);
  }

  @Put("staff-users/:id/scope")
  @ApiOperation({ summary: "Gán cơ sở và phạm vi dữ liệu cho nhân viên (rỗng là mọi cơ sở)" })
  setScope(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodBody(scopeBody)) body: z.infer<typeof scopeBody>,
  ) {
    return this.roles.scopes.save(user, id, body);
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
