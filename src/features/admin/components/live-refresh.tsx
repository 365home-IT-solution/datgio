"use client";

import { useRouter } from "next/navigation";
import { useCourtEvents } from "@/features/court/use-court-events";

/** Không hiện gì; khi đơn đặt sân thay đổi thì tải lại dữ liệu của trang server đang mở (lịch sân, danh sách đơn) */
export function LiveRefresh({ courtId }: { courtId?: number }) {
  const router = useRouter();
  useCourtEvents(courtId ?? null, () => router.refresh());
  return null;
}
