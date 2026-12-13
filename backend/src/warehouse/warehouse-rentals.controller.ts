import { Controller, Get, Param, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { WarehouseRentalsService, rentalsQuery } from "./warehouse-rentals.service.js";

/** Thuê dụng cụ: nhật ký mượn, trả gắn với dịch vụ thuê của đơn đặt sân */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/warehouse-rentals")
export class WarehouseRentalsController {
  constructor(private readonly rentals: WarehouseRentalsService) {}

  @Get()
  @ApiOperation({ summary: "Lượt thuê dụng cụ, lọc theo trạng thái, tên dụng cụ, mã đơn, khách" })
  list(@Query(new ZodBody(rentalsQuery)) query: z.infer<typeof rentalsQuery>) {
    return this.rentals.list(query);
  }

  @Get("export")
  @ApiOperation({
    summary: "Xuất nhật ký thuê dụng cụ ra Excel; trả { filename, xlsx (base64), count }",
  })
  export(@Query(new ZodBody(rentalsQuery)) query: z.infer<typeof rentalsQuery>) {
    return this.rentals.exportXlsx(query);
  }

  @Put(":id/return")
  @ApiOperation({ summary: "Đánh dấu đã trả: số đang sử dụng của vật tư giảm lại" })
  markReturned(@Param("id", new ZodBody(zId)) id: number) {
    return this.rentals.close(id, "returned");
  }

  @Put(":id/lost")
  @ApiOperation({
    summary: "Báo mất: số đang sử dụng KHÔNG tự trả lại, cần điều chỉnh tồn ở trang Vật tư",
  })
  markLost(@Param("id", new ZodBody(zId)) id: number) {
    return this.rentals.close(id, "lost");
  }
}
