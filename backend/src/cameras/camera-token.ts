import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Link ký sẵn, ngắn hạn cho video phát lại và luồng trực tiếp (như `CameraMediaToken` của 365sport). Thẻ video và ảnh không
 * gắn được token đăng nhập nên link tự mang chữ ký HMAC; đường dẫn tới Frigate/go2rtc nằm trong chữ ký do backend dựng,
 * người dùng không đổi được, và địa chỉ hay cookie của Frigate không bao giờ ra trình duyệt.
 */
export type CameraTokenKind = "vod" | "mjpeg" | "frame";

type Claims = { k: CameraTokenKind; p: string; q: Record<string, string>; exp: number };

const sign = (payload: string, secret: string) =>
  createHmac("sha256", `camera-media:${secret}`).update(payload).digest("base64url");

export function issueCameraToken(
  secret: string,
  kind: CameraTokenKind,
  path: string,
  query: Record<string, string>,
  ttlSeconds: number,
): string {
  const claims: Claims = {
    k: kind,
    p: path,
    q: query,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyCameraToken(secret: string, token: string): Claims | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Claims;
    return claims.exp > Math.floor(Date.now() / 1000) ? claims : null;
  } catch {
    return null;
  }
}
