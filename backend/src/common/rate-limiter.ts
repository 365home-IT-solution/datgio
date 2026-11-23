import { apiError } from "./errors.js";

/**
 * Giới hạn số lần thử theo khoá (vd số điện thoại) trong một khung thời gian, giữ trong bộ nhớ.
 * Mọi request đều tới từ server Next.js (cùng một IP) nên giới hạn theo số điện thoại / tài khoản,
 * không theo IP. Chạy nhiều bản backend thì cần chuyển sang Redis.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Ném lỗi 429 nếu `key` đã dùng hết lượt; nếu chưa thì ghi thêm một lượt */
  consume(key: string, message: string) {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((at) => now - at < this.windowMs);
    if (recent.length >= this.limit) {
      const retryAfter = Math.ceil((recent[0] + this.windowMs - now) / 1000);
      throw apiError(429, "too_many_attempts", message, { retryAfter });
    }
    recent.push(now);
    this.hits.set(key, recent);
  }

  /** Xoá lượt đã ghi (vd đăng nhập thành công) */
  reset(key: string) {
    this.hits.delete(key);
  }
}
