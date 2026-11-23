import * as React from "react";

/** Mốc `lg` của Tailwind */
const QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/**
 * Màn hình ≥ 1024px? Dùng khi phải quyết định có render hẳn một phần (vd bản đồ, số phòng mỗi
 * trang) chứ không chỉ ẩn bằng CSS. Server luôn trả false.
 */
export function useIsWide() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
