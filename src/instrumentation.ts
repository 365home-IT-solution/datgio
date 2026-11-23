/**
 * Chạy một lần khi server Next.js khởi động, trước khi nhận request.
 * Chỉ kiểm tra biến môi trường khi CHẠY production (`next start`): lúc build (CI không có
 * `.env.local`) và lúc dev vẫn cho phép để trống, site chạy với dữ liệu rỗng.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  // Import động: file này cũng được biên dịch cho Edge Runtime, nơi không có API Node.js
  const { assertProductionEnv } = await import("@/config/env");
  assertProductionEnv();
}
