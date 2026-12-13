import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../common/values.js";
import { AppNoticesService, noticeBody, noticesQuery } from "./app-notices.service.js";

/** Thông báo nội dung vào ứng dụng, đọc công khai theo mã (như `AskUserController` của 365sport) */
@ApiTags("public")
@Public()
@Controller("public/app-notices")
export class AppNoticesPublicController {
  constructor(private readonly notices: AppNoticesService) {}

  @Get(":id")
  @ApiOperation({ summary: "Nội dung một thông báo vào ứng dụng" })
  get(@Param("id", new ZodBody(zId)) id: number) {
    return this.notices.get(id);
  }
}

/** Soạn thông báo nội dung vào ứng dụng (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/app-notices")
export class AppNoticesAdminController {
  constructor(private readonly notices: AppNoticesService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách thông báo vào ứng dụng, tìm theo tiêu đề" })
  list(@Query(new ZodBody(noticesQuery)) query: z.infer<typeof noticesQuery>) {
    return this.notices.list(query);
  }

  @Post()
  @ApiOperation({ summary: "Thêm thông báo" })
  create(@Body(new ZodBody(noticeBody)) body: z.infer<typeof noticeBody>) {
    return this.notices.create(body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa thông báo" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(noticeBody)) body: z.infer<typeof noticeBody>,
  ) {
    return this.notices.update(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá thông báo" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.notices.remove(id);
  }
}
