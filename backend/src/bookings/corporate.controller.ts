import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  CorporateService,
  corporateBody,
  corporateListQuery,
  employeeBody,
} from "./corporate.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});
const zId = new ZodBody(z.coerce.number().int().positive());

/** Khách doanh nghiệp (như CorporateAccountController của 365sport): công ty, nhân viên, bảng kê và chốt kỳ; chỉ admin */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-corporate")
export class CorporateAdminController {
  constructor(private readonly corporate: CorporateService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách tài khoản doanh nghiệp kèm số nhân viên" })
  list(@Query(new ZodBody(corporateListQuery)) query: z.infer<typeof corporateListQuery>) {
    return this.corporate.list(query);
  }

  @Get("options")
  @ApiOperation({ summary: "Công ty đang hoạt động cho ô chọn ở form tạo đơn" })
  options() {
    return this.corporate.options();
  }

  @Get(":id")
  @ApiOperation({ summary: "Chi tiết một tài khoản doanh nghiệp" })
  get(@Param("id", zId) id: number) {
    return this.corporate.get(id);
  }

  @Post()
  @ApiBody(doc(corporateBody))
  @ApiOperation({ summary: "Thêm tài khoản doanh nghiệp" })
  create(@Body(new ZodBody(corporateBody)) body: z.infer<typeof corporateBody>) {
    return this.corporate.save(null, body);
  }

  @Put(":id")
  @ApiBody(doc(corporateBody))
  @ApiOperation({ summary: "Sửa tài khoản doanh nghiệp" })
  update(
    @Param("id", zId) id: number,
    @Body(new ZodBody(corporateBody)) body: z.infer<typeof corporateBody>,
  ) {
    return this.corporate.save(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá (mềm) tài khoản doanh nghiệp chưa còn đơn đang chạy" })
  remove(@Param("id", zId) id: number) {
    return this.corporate.remove(id);
  }

  @Get(":id/employees")
  @ApiOperation({ summary: "Nhân viên của công ty" })
  employees(@Param("id", zId) id: number) {
    return this.corporate.employees(id, false);
  }

  @Post(":id/employees")
  @ApiBody(doc(employeeBody))
  @ApiOperation({ summary: "Thêm nhân viên theo số điện thoại của khách" })
  addEmployee(
    @Param("id", zId) id: number,
    @Body(new ZodBody(employeeBody)) body: z.infer<typeof employeeBody>,
  ) {
    return this.corporate.addEmployee(id, body.phone);
  }

  @Delete(":id/employees/:employeeId")
  @ApiOperation({ summary: "Gỡ nhân viên khỏi công ty (giữ lịch sử)" })
  removeEmployee(@Param("id", zId) id: number, @Param("employeeId", zId) employeeId: number) {
    return this.corporate.removeEmployee(id, employeeId);
  }

  @Get(":id/statement")
  @ApiOperation({ summary: "Bảng kê các đơn của kỳ hiện tại để công ty thanh toán" })
  statement(@Param("id", zId) id: number) {
    return this.corporate.statement(id);
  }

  @Post(":id/close-cycle")
  @ApiOperation({ summary: "Chốt kỳ: về 0 giờ đã dùng và sang kỳ mới" })
  closeCycle(@Param("id", zId) id: number) {
    return this.corporate.closeCycle(id);
  }
}
