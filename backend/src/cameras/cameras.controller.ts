import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import {
  acknowledgeBody,
  alertsQuery,
  cameraBody,
  CamerasService,
  settingsBody,
} from "./cameras.service.js";

const listQuery = z.object({ courtId: zId.optional() });

/** Camera an ninh của sân: danh sách theo sân, thêm, sửa, xoá (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/cameras")
export class CamerasAdminController {
  constructor(private readonly cameras: CamerasService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách camera, lọc theo sân" })
  list(@Query(new ZodBody(listQuery)) query: z.infer<typeof listQuery>) {
    return this.cameras.list(query.courtId);
  }

  @Post()
  @ApiOperation({ summary: "Thêm camera cho sân" })
  create(@Body(new ZodBody(cameraBody)) body: z.infer<typeof cameraBody>) {
    return this.cameras.create(body);
  }

  @Put(":id")
  @ApiOperation({ summary: "Sửa camera; bỏ trống RTSP thì giữ nguyên" })
  update(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(cameraBody)) body: z.infer<typeof cameraBody>,
  ) {
    return this.cameras.update(id, body);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Xoá camera cùng các cảnh báo của camera" })
  remove(@Param("id", new ZodBody(zId)) id: number) {
    return this.cameras.remove(id);
  }
}

/** Kết nối tới máy chủ Frigate/go2rtc của đối tác */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/camera-settings")
export class CameraSettingsAdminController {
  constructor(private readonly cameras: CamerasService) {}

  @Get()
  @ApiOperation({ summary: "Cấu hình Frigate (không trả mật khẩu)" })
  get() {
    return this.cameras.settings();
  }

  @Put()
  @ApiOperation({ summary: "Lưu cấu hình Frigate; bỏ trống mật khẩu thì giữ mật khẩu cũ" })
  save(@Body(new ZodBody(settingsBody)) body: z.infer<typeof settingsBody>) {
    return this.cameras.saveSettings(body);
  }

  @Post("test")
  @ApiOperation({ summary: "Thử kết nối tới Frigate bằng cấu hình đã lưu" })
  test() {
    return this.cameras.test();
  }
}

/** Cảnh báo phát hiện người ngoài giờ mở cửa */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/camera-alerts")
export class CameraAlertsAdminController {
  constructor(private readonly cameras: CamerasService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách cảnh báo kèm số cảnh báo chưa xử lý" })
  list(@Query(new ZodBody(alertsQuery)) query: z.infer<typeof alertsQuery>) {
    return this.cameras.alerts(query);
  }

  @Post(":id/acknowledge")
  @ApiOperation({ summary: "Xác nhận đã kiểm tra cảnh báo" })
  acknowledge(
    @CurrentUser() user: AuthUser,
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(acknowledgeBody)) body: z.infer<typeof acknowledgeBody>,
  ) {
    return this.cameras.acknowledge(user, id, body.note);
  }
}
