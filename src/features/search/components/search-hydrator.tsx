"use client";

import { useEffect } from "react";
import { parseSearchCriteria } from "../search-params";
import { useSearchStore } from "../search-store";

/**
 * Đặt trên trang kết quả: điền thanh tìm kiếm trong header theo tiêu chí trên URL
 * (mở liên kết trực tiếp, tải lại trang, quay lại bằng nút Back).
 */
export function SearchHydrator({
  locationSlug,
  query,
}: {
  locationSlug: string;
  query: Record<string, string | undefined>;
}) {
  const hydrate = useSearchStore((state) => state.hydrate);
  // Chuỗi hoá để effect chỉ chạy lại khi tiêu chí thật sự đổi (object mới mỗi lần render)
  const queryKey = JSON.stringify(query);

  useEffect(() => {
    hydrate(parseSearchCriteria(locationSlug, JSON.parse(queryKey)));
  }, [hydrate, locationSlug, queryKey]);

  return null;
}
