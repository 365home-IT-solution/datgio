"use client";

import { useMemo, useSyncExternalStore } from "react";

const MINUTE = 60_000;

const subscribeMinute = (onChange: () => void) => {
  const timer = setInterval(onChange, MINUTE);
  return () => clearInterval(timer);
};
const currentMinute = () => Math.floor(Date.now() / MINUTE);
const noMinute = () => null;

/**
 * Giờ hiện tại (làm tròn xuống phút), cập nhật mỗi phút. Null khi render ở server: Next.js
 * prerender không được đọc giờ hiện tại, và lịch phải theo giờ máy người xem.
 */
export function useNow(): Date | null {
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, noMinute);
  return useMemo(() => (minute === null ? null : new Date(minute * MINUTE)), [minute]);
}

const SECOND = 1000;
const subscribeSecond = (onChange: () => void) => {
  const timer = setInterval(onChange, SECOND);
  return () => clearInterval(timer);
};
const currentSecond = () => Math.floor(Date.now() / SECOND) * SECOND;

/** Giờ hiện tại theo giây (ms), cập nhật mỗi giây (đếm ngược); null khi render ở server. */
export function useNowSeconds(): number | null {
  return useSyncExternalStore(subscribeSecond, currentSecond, () => null);
}
