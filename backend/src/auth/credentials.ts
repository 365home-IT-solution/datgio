import { hash, verify } from "@node-rs/argon2";
import bcrypt from "bcrypt";

/**
 * Chuẩn hoá số di động Việt Nam về dạng `0xxxxxxxxx` (cho phép khoảng trắng, dấu chấm, gạch,
 * tiền tố +84 / 84). Sai định dạng thì trả `null`. Trùng quy tắc với `src/lib/phone.ts` của Next.js.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s.-]/g, "");
  const match = /^(?:\+?84|0)([35789]\d{8})$/.exec(digits);
  return match ? `0${match[1]}` : null;
}

/** Băm mật khẩu mới bằng argon2id (tham số mặc định của @node-rs/argon2) */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

const BCRYPT = /^\$2[aby]\$/;

export function hasUsablePassword(stored: string | null): boolean {
  return Boolean(stored && (stored.startsWith("$argon2") || BCRYPT.test(stored)));
}

/**
 * Kiểm tra mật khẩu với chuỗi băm đã lưu:
 * - argon2id: do backend này tạo;
 * - bcrypt: chuỗi cũ của Laravel (`$2y$`, cùng thuật toán với `$2b$` nên đổi tiền tố để thư viện
 *   bcrypt của Node đọc được). Khớp thì `needsRehash` để băm lại bằng argon2id.
 */
export async function verifyPassword(
  stored: string | null,
  password: string,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  try {
    if (stored?.startsWith("$argon2")) {
      return { ok: await verify(stored, password), needsRehash: false };
    }
    if (stored && BCRYPT.test(stored)) {
      const ok = await bcrypt.compare(password, stored.replace(/^\$2y\$/, "$2b$"));
      return { ok, needsRehash: ok };
    }
  } catch {
    // Chuỗi băm hỏng: coi như sai mật khẩu
  }
  return { ok: false, needsRehash: false };
}
