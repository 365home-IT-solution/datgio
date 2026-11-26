import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { customerBlockBody, customerListQuery, customerStatusBody } from "./customers.schemas.js";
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

  @Post(":id/blocks/:courtId")
  @ApiBody(doc(customerBlockBody))
  @ApiOperation({ summary: "Chặn khách đặt một sân thể thao (kèm lý do)" })
  block(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Param("courtId", new ZodBody(zId)) courtId: number,
    @Body(new ZodBody(customerBlockBody)) body: z.infer<typeof customerBlockBody>,
  ) {
    return this.customers.block(user, id, courtId, body);
  }

  @Delete(":id/blocks/:courtId")
  @ApiOperation({ summary: "Bỏ chặn khách ở một sân" })
  unblock(
    @Param("id", new ZodBody(zCustomerId)) id: string,
    @Param("courtId", new ZodBody(zId)) courtId: number,
  ) {
    return this.customers.unblock(id, courtId);
  }
}
