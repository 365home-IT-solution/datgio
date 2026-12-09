import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { IntegrationSettingsService, integrationBody } from "./integration-settings.service.js";

/** Cài đặt tích hợp dịch vụ ngoài; đường dẫn không thuộc mô-đun quyền nào nên chỉ vai trò toàn quyền được vào */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/integration-settings")
export class IntegrationSettingsController {
  constructor(private readonly settings: IntegrationSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Cấu hình tích hợp (khoá bí mật chỉ cho biết đã đặt hay chưa)" })
  get() {
    return this.settings.view();
  }

  @Put()
  @ApiOperation({ summary: "Lưu cấu hình; không gửi khoá = giữ nguyên, chuỗi rỗng = xoá" })
  save(@Body(new ZodBody(integrationBody)) body: z.infer<typeof integrationBody>) {
    return this.settings.save(body.values);
  }
}
