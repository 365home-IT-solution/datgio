import { Global, Module } from "@nestjs/common";
import { CourtScopeService } from "./court-scope.service.js";
import { PermissionsService } from "./permissions.service.js";
import { RolesController } from "./roles.controller.js";
import { RolesService } from "./roles.service.js";

/** Phân quyền theo vai trò: quyền của tài khoản admin, quản lý vai trò và gán vai trò cho nhân viên */
@Global()
@Module({
  controllers: [RolesController],
  providers: [PermissionsService, RolesService, CourtScopeService],
  exports: [PermissionsService, CourtScopeService],
})
export class AccessModule {}
