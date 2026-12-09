import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { todayVietnam } from "@/features/admin/court-booking";
import { BookingCheckout, type CheckoutSlot } from "@/features/court/components/booking-checkout";
import { courtBookingApi } from "@/services/backend/court-booking-public";
import { getPublicCourt } from "@/services/backend/catalog";

/** Trang riêng của từng lượt đặt → không index */
export const metadata: Metadata = {
  title: "Xác nhận đặt lịch",
  robots: { index: false, follow: false },
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** `sân:bắt-đầu:kết-thúc,...` → danh sách khung giờ hợp lệ, tối đa 20, không trùng */
function parseSlots(raw: string): { unitId: number; start: number; end: number }[] {
  const seen = new Set<string>();
  const out: { unitId: number; start: number; end: number }[] = [];
  for (const part of raw.split(",").slice(0, 20)) {
    const [unitId, start, end] = part.split(":").map(Number);
    if (![unitId, start, end].every((n) => Number.isInteger(n) && n >= 0) || end <= start) continue;
    if (unitId <= 0 || seen.has(part)) continue;
    seen.add(part);
    out.push({ unitId, start, end });
  }
  return out;
}

function Gone() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-xl font-semibold">Các khung giờ đã chọn không còn trống</h1>
      <p className="mt-2 text-muted-foreground">
        Có thể người khác vừa đặt hoặc khung giờ đã qua. Vui lòng chọn lại.
      </p>
      <Button asChild className="mt-6 rounded-xl">
        <Link href={routes.home}>Chọn lại khung giờ</Link>
      </Button>
    </div>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/checkout">, "searchParams">) {
  await connection();
  const query = await searchParams;
  const slug = one(query.court) ?? "";
  const date = one(query.date) ?? "";
  const wanted = parseSlots(one(query.slots) ?? "");
  if (!slug || !/^\d{4}-\d{2}-\d{2}$/.test(date) || wanted.length === 0) notFound();

  const court = await getPublicCourt(slug);
  if (!court) notFound();
  if (date < todayVietnam()) return <Gone />;

  const [availability, paymentReady] = await Promise.all([
    courtBookingApi.availability(court.id, date).catch(() => null),
    courtBookingApi.paymentReady(court.id),
  ]);
  const slots: CheckoutSlot[] = [];
  for (const item of wanted) {
    const unit = availability?.units.find((u) => u.id === item.unitId);
    const cell = unit?.cells.find(
      (c) => c.start === item.start && c.end === item.end && c.state === "free",
    );
    if (unit && cell) {
      slots.push({
        unitId: unit.id,
        unitName: unit.name,
        start: cell.start,
        end: cell.end,
        price: cell.price ?? 0,
      });
    }
  }
  if (slots.length === 0) return <Gone />;
  slots.sort((a, b) => a.start - b.start || a.unitId - b.unitId);

  return (
    <BookingCheckout
      court={{
        id: court.id,
        name: court.name,
        slug: court.slug,
        address: [court.address, court.wardName, court.provinceName].filter(Boolean).join(", "),
      }}
      date={date}
      slots={slots}
      services={court.services}
      skipped={wanted.length - slots.length}
      paymentReady={paymentReady}
    />
  );
}

/**
 * Xác nhận đặt lịch: bước sau "Tiếp theo" ở lịch đặt sân (như trang `booking-checkout` của 365sport, thay cho trang chi
 * tiết sân). Khung giờ nhận từ đường dẫn rồi kiểm tra lại với lưới giờ hiện tại.
 */
export default function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  return (
    // data-compact-header: thanh trên cùng của trang tự có nút quay lại nên ẩn header chung trên điện thoại
    <div data-compact-header className="min-h-[70dvh] bg-primary">
      <Suspense fallback={<div className="mx-auto h-96 max-w-3xl px-4" aria-hidden />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
