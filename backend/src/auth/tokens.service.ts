import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { AccountKind, AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";

/** Bảng tài khoản của token: khách (customers) hay nhân viên (users) */
export type AccountTable = "customer" | "staff";

type AccessPayload = {
  sub: string;
  typ: "access";
  tbl: AccountTable;
  kind: AccountKind;
  roles: string[];
  pid: string | null;
};
type RefreshPayload = { sub: string; typ: "refresh"; tbl: AccountTable };
type RegistrationPayload = { sub: string; typ: "registration" };

/** Cặp token trả cho client sau khi đăng nhập / làm mới */
export type TokenPair = {
  accessToken: string;
  /** Thời điểm access token hết hạn (ms), để client làm mới trước khi hết */
  accessTokenExpiresAt: number;
  refreshToken: string;
};

/** Phiên đăng ký sau khi xác minh số điện thoại hiệu lực 30 phút (như 365sport) */
const REGISTRATION_TTL = 30 * 60;

/**
 * Cấp / kiểm tra JWT (HS256):
 * - access token (JWT_SECRET, ngắn hạn): gửi kèm `Authorization: Bearer` khi gọi API;
 * - refresh token (JWT_REFRESH_SECRET, dài hạn): đổi lấy cặp token mới, lúc đó đọc lại tài khoản
 *   (đã xoá / bị khoá / đổi role thì không cấp nữa);
 * - mã đăng ký tạm (JWT_SECRET, 15 phút): số điện thoại mới đã xác minh OTP.
 */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get secrets() {
    return {
      access: this.config.get("JWT_SECRET", { infer: true }),
      refresh: this.config.get("JWT_REFRESH_SECRET", { infer: true }),
    };
  }

  async issue(table: AccountTable, user: AuthUser): Promise<TokenPair> {
    const accessTtl = this.config.get("JWT_ACCESS_TTL", { infer: true });
    const access: AccessPayload = {
      sub: user.id,
      typ: "access",
      tbl: table,
      kind: user.kind,
      roles: user.roles,
      pid: user.partnerId,
    };
    const refresh: RefreshPayload = { sub: user.id, typ: "refresh", tbl: table };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(access, { secret: this.secrets.access, expiresIn: accessTtl }),
      this.jwt.signAsync(refresh, {
        secret: this.secrets.refresh,
        expiresIn: this.config.get("JWT_REFRESH_TTL", { infer: true }),
      }),
    ]);
    return { accessToken, accessTokenExpiresAt: Date.now() + accessTtl * 1000, refreshToken };
  }

  /** Dùng trong JwtStrategy: payload access token → AuthUser */
  static toUser(payload: AccessPayload): AuthUser | null {
    if (payload.typ !== "access") return null;
    return { id: payload.sub, kind: payload.kind, roles: payload.roles, partnerId: payload.pid };
  }

  async readRefresh(token: string): Promise<{ id: string; table: AccountTable }> {
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.secrets.refresh,
      });
      if (payload.typ === "refresh") return { id: payload.sub, table: payload.tbl };
    } catch {
      // Sai chữ ký / hết hạn: báo lỗi bên dưới
    }
    throw apiError(
      401,
      "invalid_refresh_token",
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    );
  }

  createRegistration(phone: string): Promise<string> {
    const payload: RegistrationPayload = { sub: phone, typ: "registration" };
    return this.jwt.signAsync(payload, {
      secret: this.secrets.access,
      expiresIn: REGISTRATION_TTL,
    });
  }

  async readRegistration(token: string): Promise<string> {
    try {
      const payload = await this.jwt.verifyAsync<RegistrationPayload>(token, {
        secret: this.secrets.access,
      });
      if (payload.typ === "registration") return payload.sub;
    } catch {
      // Sai chữ ký / hết hạn: báo lỗi bên dưới
    }
    throw apiError(
      400,
      "registration_expired",
      "Phiên đăng ký đã hết hạn (30 phút). Vui lòng xác minh lại số điện thoại và thực hiện lại từ đầu.",
    );
  }
}
