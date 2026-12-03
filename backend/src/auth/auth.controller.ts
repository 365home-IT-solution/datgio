import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { type AuthUser, CurrentUser, Kinds, Public } from "../common/access.js";
import { ZodBody } from "../common/zod-body.pipe.js";
import { CustomerAuthService } from "./customer-auth.service.js";
import { StaffAuthService } from "./staff-auth.service.js";
import { TokensService } from "./tokens.service.js";

const phoneBody = z.object({ phone: z.string().min(1, "Vui lòng nhập số điện thoại.") });

const verifyBody = phoneBody.extend({
  code: z.string().regex(/^\d{6}$/, "Mã xác minh gồm 6 chữ số."),
});

const registerBody = z.object({
  registrationToken: z.string().min(1),
  fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên.").max(255),
  dateOfBirth: z.iso.date("Ngày sinh chưa đúng."),
  password: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(200).optional(),
  referralCode: z.string().trim().max(20).optional(),
});

const profileBody = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên.").max(255).optional(),
  dateOfBirth: z.iso.date("Ngày sinh chưa đúng.").optional(),
});

const changePasswordBody = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(200),
});

const customerLoginBody = phoneBody.extend({ password: z.string().min(1).max(200) });

const staffLoginBody = z.object({
  login: z.string().trim().min(1, "Vui lòng nhập email hoặc số điện thoại."),
  password: z.string().min(1).max(200),
});

const refreshBody = z.object({ refreshToken: z.string().min(1) });

/** Schema body cho Swagger, sinh từ chính schema zod dùng để kiểm tra */
type BodySchema = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>["schema"];
const doc = (schema: z.ZodType) => ({ schema: z.toJSONSchema(schema) as BodySchema });

/** Giới hạn theo IP cho các route đăng nhập (thêm giới hạn theo số điện thoại / tài khoản trong service) */
const AUTH_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

/**
 * Đăng nhập và cấp JWT. Đăng nhập thành công trả `{ user, accessToken, accessTokenExpiresAt,
 * refreshToken }`; lỗi trả `{ statusCode, code, message }` với `code` ổn định, `message` tiếng Việt.
 */
@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly customersAuth: CustomerAuthService,
    private readonly staffAuth: StaffAuthService,
    private readonly tokens: TokensService,
  ) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("customers/otp")
  @HttpCode(200)
  @ApiOperation({ summary: "Gửi mã OTP qua Zalo tới số điện thoại khách" })
  @ApiBody(doc(phoneBody))
  requestOtp(@Body(new ZodBody(phoneBody)) body: z.infer<typeof phoneBody>) {
    return this.customersAuth.requestOtp(body.phone);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("customers/otp/verify")
  @HttpCode(200)
  @ApiOperation({
    summary: "Xác minh OTP",
    description:
      'Số đã có tài khoản: `{ status: "existing", user, ...token }`. Số mới: `{ status: "new", registrationToken }` (15 phút) cho bước đăng ký.',
  })
  @ApiBody(doc(verifyBody))
  verifyOtp(@Body(new ZodBody(verifyBody)) body: z.infer<typeof verifyBody>) {
    return this.customersAuth.verifyOtp(body.phone, body.code);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("customers/register")
  @ApiOperation({ summary: "Hoàn tất đăng ký cho số mới đã xác minh OTP" })
  @ApiBody(doc(registerBody))
  register(@Body(new ZodBody(registerBody)) body: z.infer<typeof registerBody>) {
    return this.customersAuth.register(body);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("customers/login")
  @HttpCode(200)
  @ApiOperation({ summary: "Đăng nhập khách bằng số điện thoại + mật khẩu" })
  @ApiBody(doc(customerLoginBody))
  customerLogin(@Body(new ZodBody(customerLoginBody)) body: z.infer<typeof customerLoginBody>) {
    return this.customersAuth.login(body.phone, body.password);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("staff/login")
  @HttpCode(200)
  @ApiOperation({
    summary: "Đăng nhập admin / đối tác / nhân viên (bảng users)",
    description: "`login` là email hoặc số điện thoại. `user.kind`: admin | partner | staff.",
  })
  @ApiBody(doc(staffLoginBody))
  staffLogin(@Body(new ZodBody(staffLoginBody)) body: z.infer<typeof staffLoginBody>) {
    return this.staffAuth.login(body.login, body.password);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post("refresh")
  @HttpCode(200)
  @ApiOperation({
    summary: "Đổi refresh token lấy cặp token mới",
    description: "Đọc lại tài khoản: đã xoá / bị khoá thì 401, đổi role có hiệu lực ngay.",
  })
  @ApiBody(doc(refreshBody))
  async refresh(@Body(new ZodBody(refreshBody)) body: z.infer<typeof refreshBody>) {
    const { id, table } = await this.tokens.readRefresh(body.refreshToken);
    return table === "customer" ? this.customersAuth.refresh(id) : this.staffAuth.refresh(id);
  }

  @Patch("customers/me")
  @Kinds("customer")
  @ApiBearerAuth()
  @ApiBody(doc(profileBody))
  @ApiOperation({ summary: "Khách cập nhật tên, ngày sinh" })
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(profileBody)) body: z.infer<typeof profileBody>,
  ) {
    return this.customersAuth.updateProfile(user.id, body);
  }

  @Throttle(AUTH_THROTTLE)
  @Post("customers/change-password")
  @HttpCode(200)
  @Kinds("customer")
  @ApiBearerAuth()
  @ApiBody(doc(changePasswordBody))
  @ApiOperation({ summary: "Đổi mật khẩu (khách chưa có mật khẩu thì đặt lần đầu)" })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodBody(changePasswordBody)) body: z.infer<typeof changePasswordBody>,
  ) {
    return this.customersAuth.changePassword(user.id, body);
  }

  @Post("customers/deactivate")
  @HttpCode(200)
  @Kinds("customer")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Khách tự vô hiệu hoá tài khoản" })
  deactivate(@CurrentUser() user: AuthUser) {
    return this.customersAuth.deactivate(user.id);
  }

  @Delete("customers/account")
  @Kinds("customer")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Khách tự xoá tài khoản (xoá mềm)" })
  deleteAccount(@CurrentUser() user: AuthUser) {
    return this.customersAuth.deleteAccount(user.id);
  }

  @Get("me")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Tài khoản đang đăng nhập (theo access token)" })
  me(@CurrentUser() user: AuthUser) {
    return user.kind === "customer"
      ? this.customersAuth.profile(user.id)
      : this.staffAuth.profile(user.id);
  }
}
