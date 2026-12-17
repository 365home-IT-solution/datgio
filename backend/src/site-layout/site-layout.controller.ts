import { Body, Controller, Delete, Get, Param, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { layoutBody, SiteLayoutService } from "./site-layout.service.js";

type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({
  schema: z.toJSONSchema(schema, { io: "input" }) as BodySchema,
});

/** Bố cục các trang cho website (không cần đăng nhập): chỉ các khối đang bật, theo thứ tự hiển thị */
@ApiTags("public")
@Public()
@Controller("public/site-layouts")
export class SiteLayoutPublicController {
  constructor(private readonly layouts: SiteLayoutService) {}

  @Get(":page")
  @ApiOperation({ summary: "Các khối đang bật của một trang theo thứ tự hiển thị" })
  async page(@Param("page") page: string) {
    const sections = await this.layouts.sections(page);
    return {
      sections: sections.filter((section) => section.enabled).map((section) => section.key),
    };
  }
}

/** Admin kéo thả bố cục các trang */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/site-layouts")
export class SiteLayoutAdminController {
  constructor(private readonly layouts: SiteLayoutService) {}

  @Get(":page")
  @ApiOperation({ summary: "Danh mục khối và cấu hình hiện tại của một trang" })
  page(@Param("page") page: string) {
    return this.layouts.admin(page);
  }

  @Put(":page")
  @ApiBody(doc(layoutBody))
  @ApiOperation({ summary: "Lưu thứ tự và trạng thái bật hoặc tắt các khối" })
  save(
    @Param("page") page: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(layoutBody)) body: z.infer<typeof layoutBody>,
  ) {
    return this.layouts.save(page, user.id, body);
  }

  @Delete(":page")
  @ApiOperation({ summary: "Đặt lại bố cục của trang về mặc định" })
  reset(@Param("page") page: string) {
    return this.layouts.reset(page);
  }
}
