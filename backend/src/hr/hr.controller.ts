import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import {
  CATALOG_KINDS,
  catalogBodies,
  catalogQuery,
  HrCatalogService,
  templateBody,
} from "./hr-catalog.service.js";
import { EmployeesService, employeeBody, employeeQuery } from "./employees.service.js";
import {
  attendanceBody,
  attendanceQuery,
  closeBody,
  consultationBody,
  consultationQuery,
  payBody,
  payrollQuery,
  PayrollService,
  periodsQuery,
} from "./payroll.service.js";

const id = new ZodBody(zId);
const kindPipe = new ZodBody(z.enum(CATALOG_KINDS));

/** Danh mục nhân sự: phòng ban, chức vụ, loại lương, loại phụ cấp, loại khấu trừ */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/hr/catalog")
export class HrCatalogController {
  constructor(private readonly catalog: HrCatalogService) {}

  @Get(":kind")
  @ApiOperation({ summary: "Danh sách một loại danh mục kèm số nhân viên đang dùng" })
  list(
    @Param("kind", kindPipe) kind: (typeof CATALOG_KINDS)[number],
    @Query(new ZodBody(catalogQuery)) query: z.infer<typeof catalogQuery>,
  ) {
    return this.catalog.list(kind, query);
  }

  @Post(":kind")
  @ApiOperation({ summary: "Thêm mục danh mục" })
  create(@Param("kind", kindPipe) kind: (typeof CATALOG_KINDS)[number], @Body() raw: unknown) {
    return this.catalog.create(kind, new ZodBody(catalogBodies[kind]).transform(raw));
  }

  @Put(":kind/:id")
  @ApiOperation({ summary: "Sửa mục danh mục" })
  update(
    @Param("kind", kindPipe) kind: (typeof CATALOG_KINDS)[number],
    @Param("id", id) itemId: number,
    @Body() raw: unknown,
  ) {
    return this.catalog.update(kind, itemId, new ZodBody(catalogBodies[kind]).transform(raw));
  }

  @Delete(":kind/:id")
  @ApiOperation({ summary: "Xoá mục chưa được dùng" })
  remove(
    @Param("kind", kindPipe) kind: (typeof CATALOG_KINDS)[number],
    @Param("id", id) itemId: number,
  ) {
    return this.catalog.remove(kind, itemId);
  }
}

/** Mẫu lương: loại lương, lương cơ bản và các khoản phụ cấp, khấu trừ đi kèm */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/hr/salary-templates")
export class HrTemplatesController {
  constructor(private readonly catalog: HrCatalogService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách mẫu lương" })
  list(@Query(new ZodBody(catalogQuery)) query: z.infer<typeof catalogQuery>) {
    return this.catalog.templates(query);
  }

  @Post()
  @ApiOperation({ summary: "Thêm mẫu lương" })
  create(@Body(new ZodBody(templateBody)) body: z.infer<typeof templateBody>) {
    return this.catalog.createTemplate(body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa mẫu lương" })
  update(
    @Param("id", id) templateId: number,
    @Body(new ZodBody(templateBody)) body: z.infer<typeof templateBody>,
  ) {
    return this.catalog.updateTemplate(templateId, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá mẫu lương chưa được dùng" })
  remove(@Param("id", id) templateId: number) {
    return this.catalog.removeTemplate(templateId);
  }
}

/** Nhân viên: hồ sơ, vị trí, chi nhánh, lương cơ bản, phụ cấp và khấu trừ */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/hr/employees")
export class EmployeesAdminController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách nhân viên" })
  list(@Query(new ZodBody(employeeQuery)) query: z.infer<typeof employeeQuery>) {
    return this.employees.list(query);
  }

  @Get("branches/:partnerId")
  @ApiOperation({ summary: "Chi nhánh của đối tác để chọn nơi làm việc" })
  branches(@Param("partnerId", new ZodBody(z.string().uuid())) partnerId: string) {
    return this.employees.branchOptions(partnerId);
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết nhân viên" })
  get(@Param("id", id) employeeId: number) {
    return this.employees.get(employeeId);
  }

  @Post()
  @ApiOperation({ summary: "Thêm nhân viên (mã NVxxxx tự sinh nếu bỏ trống)" })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(employeeBody)) body: z.infer<typeof employeeBody>,
  ) {
    return this.employees.create(user, body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa nhân viên" })
  update(
    @CurrentUser() user: AuthUser,
    @Param("id", id) employeeId: number,
    @Body(new ZodBody(employeeBody)) body: z.infer<typeof employeeBody>,
  ) {
    return this.employees.update(user, employeeId, body);
  }
}

/** Chấm công theo ngày, nhật ký tư vấn và bảng lương theo tháng */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/hr")
export class PayrollAdminController {
  constructor(private readonly payroll: PayrollService) {}

  @Get("attendance")
  @ApiOperation({ summary: "Chấm công của một đối tác trong tháng" })
  attendance(@Query(new ZodBody(attendanceQuery)) query: z.infer<typeof attendanceQuery>) {
    return this.payroll.attendance(query);
  }

  @Put("attendance")
  @ApiOperation({ summary: "Ghi hoặc sửa chấm công một ngày của một nhân viên" })
  saveAttendance(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(attendanceBody)) body: z.infer<typeof attendanceBody>,
  ) {
    return this.payroll.saveAttendance(user, body);
  }

  @Delete("attendance/:id")
  @ApiOperation({ summary: "Xoá một dòng chấm công" })
  removeAttendance(@Param("id", id) rowId: number) {
    return this.payroll.removeAttendance(rowId);
  }

  @Get("consultations")
  @ApiOperation({ summary: "Nhật ký tư vấn khách của nhân viên" })
  consultations(@Query(new ZodBody(consultationQuery)) query: z.infer<typeof consultationQuery>) {
    return this.payroll.consultations(query);
  }

  @Post("consultations")
  @ApiOperation({ summary: "Ghi một lượt tư vấn" })
  createConsultation(@Body(new ZodBody(consultationBody)) body: z.infer<typeof consultationBody>) {
    return this.payroll.createConsultation(body);
  }

  @Delete("consultations/:id")
  @ApiOperation({ summary: "Xoá một lượt tư vấn" })
  removeConsultation(@Param("id", id) rowId: number) {
    return this.payroll.removeConsultation(rowId);
  }

  @Get("payroll/report")
  @ApiOperation({ summary: "Bảng lương tháng: ảnh chụp nếu đã chốt, không thì tính mới" })
  report(@Query(new ZodBody(payrollQuery)) query: z.infer<typeof payrollQuery>) {
    return this.payroll.report(query);
  }

  @Get("payroll/periods")
  @ApiOperation({ summary: "Các kỳ lương" })
  periods(@Query(new ZodBody(periodsQuery)) query: z.infer<typeof periodsQuery>) {
    return this.payroll.periods(query);
  }

  @Post("payroll/close")
  @ApiOperation({ summary: "Chốt kỳ lương tháng" })
  close(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(closeBody)) body: z.infer<typeof closeBody>,
  ) {
    return this.payroll.close(user, body);
  }

  @Post("payroll/periods/:id/reopen")
  @ApiOperation({ summary: "Mở lại kỳ đã chốt (chưa có phiếu nào đã trả)" })
  reopen(@Param("id", id) periodId: number) {
    return this.payroll.reopen(periodId);
  }

  @Post("payroll/slips/:id/pay")
  @ApiOperation({ summary: "Đánh dấu đã trả phiếu lương" })
  pay(@Param("id", id) slipId: number, @Body(new ZodBody(payBody)) body: z.infer<typeof payBody>) {
    return this.payroll.pay(slipId, body);
  }
}
