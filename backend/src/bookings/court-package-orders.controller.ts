import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { memoryStorage } from "multer";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId } from "../rooms/values.js";
import {
  CourtPackageOrdersService,
  createOrderBody,
  orderQuery,
  rejectProofBody,
} from "./court-package-orders.service.js";

const upload = FileInterceptor("file", {
  storage: memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1, fields: 2 },
});

/** Khách tự mua gói nhiều buổi bằng QR (như `purchase` của `CustomerPackageApiController` ở 365sport) */
@ApiTags("court-packages")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-package-orders")
export class CourtPackageOrdersController {
  constructor(private readonly orders: CourtPackageOrdersService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: "Tạo đơn mua gói: trả mã đơn và thông tin chuyển khoản VietQR (hạn 60 phút)",
  })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(createOrderBody)) body: z.infer<typeof createOrderBody>,
    @Ip() ip: string,
  ) {
    return this.orders.create(user, body.planId, ip || null);
  }

  @Get(":code")
  @ApiOperation({ summary: "Đơn mua gói của tôi: trạng thái và thông tin chuyển khoản" })
  get(@CurrentUser() user: AuthUser, @Param("code") code: string) {
    return this.orders.get(user, code);
  }

  @Post(":code/payment-proof")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(upload)
  @ApiOperation({
    summary: "Tải ảnh biên lai chuyển khoản cho đơn mua gói (JPG, PNG, WebP tối đa 8 MB)",
  })
  proof(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.orders.upload(user, code, file);
  }
}

/** Đơn mua gói của khách: xem, xác nhận đã nhận tiền, từ chối biên lai, huỷ (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/court-package-orders")
export class CourtPackageOrdersAdminController {
  constructor(private readonly orders: CourtPackageOrdersService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách đơn mua gói, lọc theo trạng thái hoặc biên lai chờ duyệt" })
  list(@Query(new ZodBody(orderQuery)) query: z.infer<typeof orderQuery>) {
    return this.orders.list(query);
  }

  @Post(":id/confirm")
  @ApiOperation({ summary: "Xác nhận đã nhận tiền: kích hoạt gói cho khách" })
  confirm(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.orders.confirm(user, id);
  }

  @Post(":id/reject-proof")
  @ApiOperation({ summary: "Từ chối biên lai chưa hợp lệ kèm lý do, khách tải lại" })
  reject(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(rejectProofBody)) body: z.infer<typeof rejectProofBody>,
  ) {
    return this.orders.rejectProof(id, body.reason);
  }

  @Post(":id/cancel")
  @ApiOperation({ summary: "Huỷ đơn chưa thanh toán" })
  cancel(@Param("id", new ZodBody(zId)) id: number) {
    return this.orders.cancel(id);
  }
}
