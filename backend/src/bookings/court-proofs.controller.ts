import { Body, Controller, Param, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { memoryStorage } from "multer";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { zId, zText } from "../common/values.js";
import { CourtProofsService } from "./court-proofs.service.js";
import { BookingsService } from "./bookings.service.js";

const upload = FileInterceptor("file", {
  storage: memoryStorage(),
  // +1 byte để dịch vụ báo lỗi tiếng Việt thay vì lỗi mặc định của multer khi vượt giới hạn
  limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1, fields: 3 },
});

const guestFields = z.object({ phone: z.string().trim().min(9).max(20) });
const rejectBody = z.object({ reason: zText(500).optional() });

/** Tải ảnh biên lai chuyển khoản của khách đã đăng nhập */
@ApiTags("court-proofs")
@ApiBearerAuth()
@Kinds("customer")
@Controller("court-bookings")
export class CourtProofsController {
  constructor(
    private readonly proofs: CourtProofsService,
    private readonly bookings: BookingsService,
  ) {}

  @Post(":code/payment-proof")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(upload)
  @ApiOperation({
    summary: "Tải ảnh biên lai chuyển khoản cho đơn chờ thanh toán (JPG, PNG, WebP tối đa 8 MB)",
    description: "Đơn chuyển sang chờ duyệt, hạn giữ chỗ kéo dài ít nhất 2 giờ để sân kịp duyệt.",
  })
  async upload(
    @CurrentUser() user: AuthUser,
    @Param("code") code: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    const row = await this.bookings.customerRow(user, code);
    return this.proofs.upload(row, file);
  }
}

/** Tải ảnh biên lai chuyển khoản của khách vãng lai (mã đơn kèm số điện thoại) */
@ApiTags("guest")
@Controller("guest/court-bookings")
export class GuestProofsController {
  constructor(
    private readonly proofs: CourtProofsService,
    private readonly bookings: BookingsService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("by-code/:code/payment-proof")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(upload)
  @ApiOperation({
    summary:
      "Tải ảnh biên lai chuyển khoản theo mã đơn (trang xem đơn công khai, không cần số điện thoại)",
  })
  async uploadByCode(
    @Param("code") code: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    const row = await this.bookings.publicRow(code);
    return this.proofs.upload(row, file);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(":code/payment-proof")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(upload)
  @ApiOperation({
    summary: "Khách vãng lai tải ảnh biên lai chuyển khoản (kèm số điện thoại của đơn)",
  })
  async upload(
    @Param("code") code: string,
    @Body(new ZodBody(guestFields)) body: z.infer<typeof guestFields>,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    const row = await this.bookings.guestRow(code, body.phone);
    return this.proofs.upload(row, file);
  }
}

/** Duyệt hoặc từ chối biên lai chuyển khoản (chỉ admin) */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin", "partner")
@Controller("admin/court-bookings")
export class CourtProofsAdminController {
  constructor(private readonly proofs: CourtProofsService) {}

  @Post(":id/approve-transfer")
  @ApiOperation({
    summary: "Duyệt biên lai: ghi nhận khoản chuyển khoản còn thiếu và xác nhận đơn, báo khách",
  })
  approve(@CurrentUser() user: AuthUser, @Param("id", new ZodBody(zId)) id: number) {
    return this.proofs.approve(user, id);
  }

  @Post(":id/reject-transfer")
  @ApiOperation({ summary: "Từ chối biên lai chưa hợp lệ, báo khách tải lại (đơn không bị huỷ)" })
  reject(
    @Param("id", new ZodBody(zId)) id: number,
    @Body(new ZodBody(rejectBody)) body: z.infer<typeof rejectBody>,
  ) {
    return this.proofs.reject(id, body.reason ?? null);
  }
}
