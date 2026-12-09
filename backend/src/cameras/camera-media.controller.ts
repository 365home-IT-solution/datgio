import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { Readable } from "node:stream";
import { Public } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { type CameraTokenKind, verifyCameraToken } from "./camera-token.js";
import { CamerasService } from "./cameras.service.js";
import { frigateFetch } from "./frigate-client.js";

/** Luồng trực tiếp tự dừng sau chừng này phút để không giữ kết nối mãi khi trình duyệt treo */
const MAX_LIVE_MS = 30 * 60_000;

const FORWARDED = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "cache-control",
];

/**
 * Chuyển tiếp video phát lại và luồng trực tiếp từ Frigate/go2rtc tới trình duyệt qua link ký sẵn (không cần đăng nhập vì
 * thẻ video, ảnh không gắn được token). Đường dẫn tới máy chủ camera lấy từ chữ ký, không từ người gọi.
 */
@ApiTags("public")
@Public()
@Controller("public")
export class CameraMediaController {
  constructor(
    private readonly cameras: CamerasService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private async forward(
    token: string,
    allowed: CameraTokenKind[],
    request: Request,
    response: Response,
  ) {
    const claims = verifyCameraToken(this.config.get("JWT_SECRET", { infer: true }), token);
    if (!claims || !allowed.includes(claims.k)) {
      throw apiError(403, "camera_link_invalid", "Link camera không hợp lệ hoặc đã hết hạn.");
    }
    const connection = await this.cameras.connection();
    if (!connection) throw apiError(404, "camera_not_configured", "Chưa cấu hình máy chủ camera.");

    const abort = new AbortController();
    // Người xem rời đi hoặc tới giờ giới hạn thì ngắt luồng từ máy chủ camera
    request.on("close", () => abort.abort());
    const limit = claims.k === "mjpeg" ? setTimeout(() => abort.abort(), MAX_LIVE_MS) : null;

    const upstream = await frigateFetch(connection, claims.p, {
      query: claims.q,
      headers: request.headers.range ? { Range: String(request.headers.range) } : {},
      signal: abort.signal,
      ...(claims.k !== "mjpeg" && { timeoutMs: 20_000 }),
    });
    if (!upstream || !upstream.body) {
      if (limit) clearTimeout(limit);
      throw apiError(502, "camera_unreachable", "Không kết nối được máy chủ camera.");
    }
    response.status(upstream.status);
    for (const name of FORWARDED) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    response.setHeader("Cache-Control", "private, no-store");
    const body = Readable.fromWeb(upstream.body as never);
    body.on("error", () => response.end());
    body.on("close", () => limit && clearTimeout(limit));
    body.pipe(response);
  }

  @Get("camera-media/:token/:file")
  @ApiOperation({ summary: "Video phát lại ghi hình qua link ký sẵn (hỗ trợ tua)" })
  media(@Param("token") token: string, @Req() request: Request, @Res() response: Response) {
    return this.forward(token, ["vod"], request, response);
  }

  @Get("camera-live/:token/:file")
  @ApiOperation({ summary: "Luồng trực tiếp MJPEG hoặc ảnh chụp nhanh qua link ký sẵn" })
  live(@Param("token") token: string, @Req() request: Request, @Res() response: Response) {
    return this.forward(token, ["mjpeg", "frame"], request, response);
  }
}
