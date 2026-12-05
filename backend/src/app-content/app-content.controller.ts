import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import { AppContentService, bannerBody, bannersQuery, popupBody } from "./app-content.service.js";

/** Banner và popup cho app và website (không cần đăng nhập) */
@ApiTags("public")
@Public()
@Controller("public")
export class AppContentPublicController {
  constructor(private readonly content: AppContentService) {}

  @Get("banners")
  @ApiOperation({ summary: "Banner đang bật, theo thứ tự hiển thị" })
  banners() {
    return this.content.publicBanners();
  }

  @Get("popups")
  @ApiOperation({ summary: "Ảnh popup chào theo thứ tự đã sắp xếp" })
  popups() {
    return this.content.publicPopups();
  }
}

/** Quản lý banner (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/banners")
export class BannersAdminController {
  constructor(private readonly content: AppContentService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách banner, tìm theo tiêu đề, lọc bật tắt" })
  list(@Query(new ZodBody(bannersQuery)) query: z.infer<typeof bannersQuery>) {
    return this.content.banners(query);
  }

  @Post()
  @ApiOperation({ summary: "Thêm banner (ảnh chọn từ thư viện)" })
  create(@Body(new ZodBody(bannerBody)) body: z.infer<typeof bannerBody>) {
    return this.content.createBanner(body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa banner" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(bannerBody)) body: z.infer<typeof bannerBody>,
  ) {
    return this.content.updateBanner(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá banner" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.content.removeBanner(id);
  }
}

/** Quản lý ảnh popup (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/popups")
export class PopupsAdminController {
  constructor(private readonly content: AppContentService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách ảnh popup theo thứ tự" })
  list() {
    return this.content.popups();
  }

  @Post()
  @ApiOperation({ summary: "Thêm ảnh popup" })
  create(@Body(new ZodBody(popupBody)) body: z.infer<typeof popupBody>) {
    return this.content.createPopup(body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa ảnh popup" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(popupBody)) body: z.infer<typeof popupBody>,
  ) {
    return this.content.updatePopup(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá ảnh popup" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.content.removePopup(id);
  }
}
