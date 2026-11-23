import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import type { AuthUser } from "../common/access.js";
import type { Env } from "../config/env.js";
import { TokensService } from "./tokens.service.js";

/**
 * Đọc access token từ `Authorization: Bearer`, kiểm tra chữ ký + hạn bằng JWT_SECRET, gắn AuthUser vào
 * `req.user`. Refresh token / mã đăng ký (cùng hoặc khác khoá) bị loại nhờ trường `typ`.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService<Env, true>) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.get("JWT_SECRET", { infer: true }),
      algorithms: ["HS256"],
    });
  }

  validate(payload: Parameters<typeof TokensService.toUser>[0]): AuthUser | false {
    return TokensService.toUser(payload) ?? false;
  }
}
