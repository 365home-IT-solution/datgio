"use client";

import { useEffect, useRef, useState } from "react";

/**
 * `true` khi phần tử vào (hoặc gần) viewport — chỉ bật một lần.
 * Dùng để trì hoãn tải JS nặng (video player) cho tới khi người dùng sắp thấy nó.
 */
export function useInView<T extends Element>({ rootMargin = "200px" } = {}) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || inView) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [inView, rootMargin]);

  return { ref, inView } as const;
}
