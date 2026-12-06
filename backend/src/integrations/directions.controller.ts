import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { DirectionsService, directionsBody } from "./directions.service.js";

/** Chỉ đường cho bản đồ website và app (không cần đăng nhập) */
@ApiTags("public")
@Public()
@Controller("public/directions")
export class DirectionsPublicController {
  constructor(private readonly directions: DirectionsService) {}

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: "Tuyến đường giữa hai điểm; 422 kèm fallback: true thì dùng OSRM công cộng",
  })
  route(@Body(new ZodBody(directionsBody)) body: z.infer<typeof directionsBody>) {
    return this.directions.route(body);
  }
}

/** Lượt dẫn đường còn lại; đường dẫn không thuộc mô-đun quyền nào nên chỉ vai trò toàn quyền được xem */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/integration-settings/directions-quota")
export class DirectionsAdminController {
  constructor(private readonly directions: DirectionsService) {}

  @Get()
  @ApiOperation({ summary: "Quota OpenRouteService ở lần gọi gần nhất" })
  async quota() {
    return { quota: await this.directions.quota() };
  }
}
