import { Module } from "@nestjs/common";
import { EmployeesService } from "./employees.service.js";
import { HrCatalogService } from "./hr-catalog.service.js";
import {
  EmployeesAdminController,
  HrCatalogController,
  HrTemplatesController,
  PayrollAdminController,
} from "./hr.controller.js";
import { PayrollService } from "./payroll.service.js";

/** Nhân sự (như Modules/Employee của 365sport): nhân viên, danh mục lương, chấm công, tư vấn, bảng lương tháng */
@Module({
  controllers: [
    HrCatalogController,
    HrTemplatesController,
    EmployeesAdminController,
    PayrollAdminController,
  ],
  providers: [HrCatalogService, EmployeesService, PayrollService],
})
export class HrModule {}
