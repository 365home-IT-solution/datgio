import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import {
  customerCreateBody,
  customerListQuery,
  customerStatusBody,
  customerUpdateBody,
  assignCouponBody,
} from "./customers.schemas.js";
import { CustomersService } from "./customers.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];

const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

const zCustomerId = z.string().uuid("Mã khách hàng không hợp lệ.");

/** Quản lý khách hàng (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/customer-accounts")
export class CustomersAdminController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách khách hàng: tìm theo tên hoặc SĐT, lọc trạng thái" })
  list(@Query(new ZodBody(customerListQuery)) query: z.infer<typeof customerListQuery>) {
    return this.customers.list(query);
  }

  @Post()
  @ApiBody(doc(customerCreateBody))
  @ApiOperation({ summary: "Tạo khách (khách đến sân trực tiếp): tên, số điện thoại, ngày sinh" })
  create(@Body(new ZodBody(customerCreateBody)) body: z.infer<typeof customerCreateBody>) {
    return this.customers.create(body);
  }

  @Post("assign-coupon")
  @ApiBody(doc(assignCouponBody))
  @ApiOperation({ summary: "Gán một mã giảm giá cho nhiều khách" })
  assignCoupon(@Body(new ZodBody(assignCouponBody)) body: z.infer<typeof assignCouponBody>) {
    return this.customers.assignCoupon(body);
  }

  @Get(":id")
  @ApiOperation({
    summary: "Hồ sơ khách: thông tin, người đi cùng, đơn đặt sân gần đây, sân đang chặn",
  })
  detail(@Param("id", new ZodBody(zCustomerId)) id: string) {
    return this.customers.detail(id);
  }

  @Patch(":id/status")
  @ApiBody(doc(customerStatusBody))
  @ApiOperation({ summary: "Khoá hoặc mở lại tài khoản khách" })
  setStatus(
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Body(new ZodBody(customerStatusBody)) body: z.infer<typeof customerStatusBody>,
  ) {
    return this.customers.setStatus(id, body);
  }

  @Patch(":id")
  @ApiBody(doc(customerUpdateBody))
  @ApiOperation({ summary: "Sửa họ tên, ngày sinh, số điện thoại và xác thực số của khách" })
  update(
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Body(new ZodBody(customerUpdateBody)) body: z.infer<typeof customerUpdateBody>,
  ) {
    return this.customers.update(id, body);
  }

  @Post(":id/restore")
  @ApiOperation({ summary: "Khôi phục khách đã xoá (xoá mềm)" })
  restore(@Param("id", new ZodBody(zCustomerId)) id: string) {
    return this.customers.restore(id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá khách (xoá mềm, giải phóng số điện thoại)" })
  remove(@Param("id", new ZodBody(zCustomerId)) id: string) {
    return this.customers.remove(id);
  }
}
