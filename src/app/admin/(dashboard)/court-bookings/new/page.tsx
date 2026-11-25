import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtBookingForm } from "@/features/admin/components/court-booking-form";
import { isDate, todayVietnam } from "@/features/admin/court-booking";

export const metadata: Metadata = { title: "Tạo đơn đặt sân" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Tạo đơn đặt sân tại quầy. Lịch sân dẫn tới đây kèm `?court=&date=&unit=&start=` để chọn sẵn sân, ngày
 * và ô giờ đã bấm.
 */
export default async function NewCourtBookingPage({
  searchParams,
}: PageProps<"/admin/court-bookings/new">) {
  const params = await searchParams;
  const today = todayVietnam();
  const rawDate = one(params.date);
  const date = isDate(rawDate) && rawDate >= today ? rawDate : today;
  const courtId = Number(one(params.court)) || null;
  const unitId = Number(one(params.unit)) || null;
  const start = Number(one(params.start));

  const [courts, availability] = await loadAdmin((api, token) =>
    Promise.all([
      api.courts(token, { status: "active", limit: 100 }),
      courtId ? api.courtAvailability(courtId, date) : Promise.resolve(null),
    ]),
  );

  // Chỉ chọn sẵn ô còn trống
  const cell = unitId
    ? availability?.units
        .find((unit) => unit.id === unitId)
        ?.cells.find((candidate) => candidate.start === start && candidate.state === "free")
    : undefined;

  return (
    <>
      <section className="flex items-center gap-3 rounded-3xl bg-background p-5">
        <Link
          prefetch={false}
          href={routes.adminCourtBookings}
          aria-label="Về danh sách đặt sân"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">Tạo đơn đặt sân</h1>
          <p className="text-sm text-muted-foreground">
            Nhập đơn cho khách gọi điện hoặc đặt trực tiếp tại quầy.
          </p>
        </div>
      </section>
      <CourtBookingForm
        courts={courts.items.map((court) => ({
          id: court.id,
          name: court.name,
          category: court.category.name,
        }))}
        initialCourtId={courtId}
        initialDate={date}
        initialAvailability={availability}
        initialCells={cell && unitId ? [`${unitId}:${cell.start}`] : []}
        today={today}
      />
    </>
  );
}
