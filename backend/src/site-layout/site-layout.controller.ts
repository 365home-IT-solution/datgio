import { Body, Controller, Delete, Get, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { layoutBody, SiteLayoutService } from "./site-layout.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Bố cục trang chủ cho website (không cần đăng nhập): chỉ các khối đang bật, theo thứ tự hiển thị */
@ApiTags("public")
@Public()
@Controller("public/site-layouts")
export class SiteLayoutPublicController {
  constructor(private readonly layouts: SiteLayoutService) {}

  @Get("home")
  @ApiOperation({ summary: "Các khối đang bật của trang chủ theo thứ tự hiển thị" })
  async home() {
    const sections = await this.layouts.home();
    return {
      sections: sections.filter((section) => section.enabled).map((section) => section.key),
    };
  }
}

/** Admin kéo thả bố cục trang chủ */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/site-layouts")
export class SiteLayoutAdminController {
  constructor(private readonly layouts: SiteLayoutService) {}

  @Get("home")
  @ApiOperation({ summary: "Danh mục khối và cấu hình hiện tại của trang chủ" })
  home() {
    return this.layouts.adminHome();
  }

  @Put("home")
  @ApiBody(doc(layoutBody))
  @ApiOperation({ summary: "Lưu thứ tự và trạng thái bật hoặc tắt các khối trang chủ" })
  save(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(layoutBody)) body: z.infer<typeof layoutBody>,
  ) {
    return this.layouts.saveHome(user.id, body);
  }

  @Delete("home")
  @ApiOperation({ summary: "Đặt lại bố cục trang chủ về mặc định" })
  reset() {
    return this.layouts.resetHome();
  }
}
