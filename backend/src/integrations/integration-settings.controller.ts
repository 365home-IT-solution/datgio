import { Body, Controller, Get, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { IntegrationSettingsService, integrationBody } from "./integration-settings.service.js";
import { MailService } from "./mail.service.js";

const testEmailBody = z.object({
  to: z.string().trim().email("Email chưa đúng.").max(255),
});

/** Cài đặt tích hợp dịch vụ ngoài; đường dẫn không thuộc mô-đun quyền nào nên chỉ vai trò toàn quyền được vào */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/integration-settings")
export class IntegrationSettingsController {
  constructor(
    private readonly settings: IntegrationSettingsService,
    private readonly mail: MailService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Cấu hình tích hợp (khoá bí mật chỉ cho biết đã đặt hay chưa)" })
  get() {
    return this.settings.view();
  }

  @Post("test-email")
  @ApiOperation({ summary: "Gửi thư thử bằng cấu hình SMTP đang dùng để kiểm tra" })
  testEmail(@Body(new ZodBody(testEmailBody)) body: z.infer<typeof testEmailBody>) {
    return this.mail.sendTest(body.to);
  }

  @Put()
  @ApiOperation({ summary: "Lưu cấu hình; không gửi khoá = giữ nguyên, chuỗi rỗng = xoá" })
  save(@Body(new ZodBody(integrationBody)) body: z.infer<typeof integrationBody>) {
    return this.settings.save(body.values);
  }
}
