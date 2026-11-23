"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useDraftStore } from "./draft-store";
import { usePartnerStore } from "./partner-store";

let hydration: Promise<unknown> | null = null;
let hydrated = false;

/**
 * Nạp dữ liệu đối tác từ trình duyệt (bản nháp, bài đăng) đúng một lần cho cả phiên, và chờ đọc xong
 * phiên đăng nhập (NextAuth). Trả về `true` khi cả hai đã xong; trước đó hiển thị khung chờ để server
 * và client khớp nhau.
 */
export function usePartnerHydrated(): boolean {
  const { status } = useSession();
  // Lần tải trang đầu luôn là false ở cả server lẫn client; chuyển trang sau đó dùng ngay dữ liệu đã nạp
  const [ready, setReady] = useState(() => hydrated);
  useEffect(() => {
    if (hydrated) return;
    hydration ??= Promise.all([
      useDraftStore.persist.rehydrate(),
      usePartnerStore.persist.rehydrate(),
    ]).finally(() => {
      hydrated = true;
    });
    let active = true;
    void hydration.finally(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);
  return ready && status !== "loading";
}
