import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Mã hoá hai chiều (AES-256-GCM) cho mật khẩu Frigate và địa chỉ RTSP lưu trong database, như cast `encrypted` của
 * 365sport. Khoá suy ra từ `JWT_SECRET`; đổi khoá đó thì phải nhập lại các giá trị đã lưu (giải mã lỗi trả `null`).
 */
const key = (secret: string) => createHash("sha256").update(`camera:${secret}`).digest();

export function encryptSecret(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64")).join(".");
}

export function decryptSecret(stored: string | null, secret: string): string | null {
  if (!stored) return null;
  const [iv, tag, body] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  if (!iv || !tag || !body) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
