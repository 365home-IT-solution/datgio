import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Mã hoá khoá bí mật của dịch vụ ngoài (vd khoá PayOS của đối tác) trước khi lưu database: AES-256-GCM, khoá dẫn xuất từ
 * `secret` kèm nhãn mục đích để mỗi loại dữ liệu một khoá. Chuỗi lưu có dạng `iv.tag.dữ liệu` (base64url).
 */
const keyFor = (secret: string, purpose: string) =>
  createHash("sha256").update(`${purpose}:${secret}`).digest();

export function sealSecret(plain: string, secret: string, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret, purpose), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

/** Giải mã; chuỗi hỏng hoặc sai khoá (đổi `JWT_SECRET`) trả `null` */
export function openSecret(sealed: string, secret: string, purpose: string): string | null {
  try {
    const [iv, tag, data] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
    if (!iv || !tag || !data) return null;
    const decipher = createDecipheriv("aes-256-gcm", keyFor(secret, purpose), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
