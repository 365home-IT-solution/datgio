"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { SessionProvider } from "next-auth/react";

/**
 * Provider dùng chung cho client & admin:
 * - NextAuth: phiên đăng nhập (`useSession`), chỉ chứa thông tin tài khoản, không có token;
 * - Motion: LazyMotion chỉ tải feature `domAnimation` (bundle nhỏ hơn `motion` đầy đủ),
 *   tôn trọng prefers-reduced-motion.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </LazyMotion>
    </SessionProvider>
  );
}
