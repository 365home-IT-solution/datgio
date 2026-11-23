import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** So sánh secret chống timing attack. Secret rỗng luôn trả false. */
export function safeEqual(received: string | null | undefined, expected: string): boolean {
  if (!received || !expected) return false;
  const a = createHash("sha256").update(received).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
