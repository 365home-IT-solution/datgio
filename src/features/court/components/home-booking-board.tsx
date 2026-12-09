import { connection } from "next/server";
import { getAllCourts } from "@/features/court/all-courts";
import { LazyBookingBoard } from "@/features/court/components/lazy-booking-board";

/** Lịch đặt sân trực tuyến của trang chủ: chỉ gồm sân đang hiển thị; backend lỗi hoặc chưa có sân thì không hiện */
export async function HomeBookingBoard({ className }: { className?: string }) {
  await connection();
  const { courts } = await getAllCourts();
  if (courts.length === 0) return null;
  return (
    <div className={className}>
      <LazyBookingBoard
        courts={courts.slice(0, 12).map(({ id, name, slug, unitCount, provinceName }) => ({
          id,
          name,
          slug,
          unitCount,
          provinceName,
        }))}
      />
    </div>
  );
}
