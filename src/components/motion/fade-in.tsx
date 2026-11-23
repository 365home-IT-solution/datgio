"use client";

import * as m from "motion/react-m";
import type { HTMLMotionProps } from "motion/react";

/**
 * Hiện dần khi cuộn tới (Framer Motion / Motion).
 * Dùng `m.*` + LazyMotion ở Providers để giảm JS tải về.
 */
export function FadeIn({
  delay = 0,
  y = 16,
  ...props
}: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <m.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10% 0px" }}
      transition={{ duration: 0.5, ease: "easeOut", delay }}
      {...props}
    />
  );
}
