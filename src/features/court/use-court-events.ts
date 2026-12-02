"use client";

import { useEffect, useRef } from "react";

/** Gộp nhiều tin liên tiếp thành một lần tải lại, cộng chút ngẫu nhiên để nhiều trang không cùng tải một lúc */
const DEBOUNCE_MS = 400;
const JITTER_MS = 600;

/**
 * Nghe tin thời gian thực của lưới giờ đặt sân: khi đơn của sân (hoặc mọi sân nếu `courtId` rỗng) được tạo, huỷ, đổi hoặc
 * thu tiền thì gọi `onChange` để trang tải lại ô trống. Chỉ giữ kết nối khi tab đang hiện; quay lại tab hoặc nối lại sau khi
 * đứt thì tải lại một lần để không sót thay đổi. Trình duyệt tự nối lại khi đứt mạng.
 */
export function useCourtEvents(courtId: number | null, onChange: () => void) {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasOpen = false;

    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), DEBOUNCE_MS + Math.random() * JITTER_MS);
    };
    const open = () => {
      if (source || document.hidden) return;
      source = new EventSource(`/api/court/events${courtId ? `?court=${courtId}` : ""}`);
      source.addEventListener("changed", fire);
      source.onopen = () => {
        // Nối lại sau khi đứt: có thể đã lỡ tin trong lúc mất kết nối
        if (wasOpen) fire();
        wasOpen = true;
      };
    };
    const close = () => {
      source?.close();
      source = null;
      wasOpen = false;
    };
    const onVisibility = () => {
      if (document.hidden) close();
      else {
        open();
        fire();
      }
    };

    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(timer);
      close();
    };
  }, [courtId]);
}
