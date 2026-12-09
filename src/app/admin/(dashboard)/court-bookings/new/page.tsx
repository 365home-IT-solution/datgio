import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { CourtBookingForm } from "@/features/admin/components/court-booking-form";
import { cellKey, isDate, todayVietnam } from "@/features/admin/court-booking";

export const metadata: Metadata = { title: "Tạo đơn đặt sân" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Tạo đơn đặt sân tại quầy theo luồng của 365sport: Đối tác, Chi nhánh, Sân, lưới ngày × khung giờ.
 * Lịch sân dẫn tới đây kèm `?court=&unit=&date=&start=` để chọn sẵn chi nhánh, sân và ô giờ đã bấm.
 */
export default async function NewCourtBookingPage({
  searchParams,
}: PageProps<"/admin/court-bookings/new">) {
  const params = await searchParams;
  const courtId = Number(one(params.court)) || null;
  const requestedUnit = Number(one(params.unit)) || null;
  // Lịch nhanh ở Tổng quan gửi nhiều ô đã chọn: `cells=2026-12-07|540,2026-12-08|600`
  const picked = (one(params.cells) ?? "")
    .split(",")
    .map((item) => item.split("|"))
    .filter(
      (parts): parts is [string, string] =>
        parts.length === 2 &&
        isDate(parts[0]) &&
        parts[0] >= todayVietnam() &&
        Number.isInteger(Number(parts[1])),
    )
    .map(([day, minute]) => ({ day, minute: Number(minute) }))
    .slice(0, 60);
  const rawDate = one(params.date);
  const firstPicked = picked.map((item) => item.day).sort()[0];
  const date = firstPicked ?? (isDate(rawDate) && rawDate >= todayVietnam() ? rawDate : undefined);
  const start = Number(one(params.start));

  const { partners, courts, units, calendar, partnerId } = await loadAdmin(async (api, token) => {
    const [partners, courts] = await Promise.all([
      api.partners(token),
      api.courts(token, { status: "active", limit: 100 }),
    ]);
    const court = courtId ? courts.items.find((item) => item.id === courtId) : undefined;
    if (!court) return { partners, courts, units: [], calendar: null, partnerId: "" };

    const detail = await api.court(token, court.id);
    const units = detail.units.map((unit) => ({ id: unit.id, name: unit.name }));
    // Chi nhánh chỉ có một sân thì chọn luôn
    const unitId = requestedUnit ?? (units.length === 1 ? units[0].id : null);
    const calendar =
      unitId && units.some((unit) => unit.id === unitId)
        ? await api.courtCalendar(court.id, unitId, date, picked.length ? 16 : undefined)
        : null;
    // "none" là giá trị ô "Đối tác" cho chi nhánh chưa gán đối tác (khớp NO_PARTNER trong form)
    return { partners, courts, units, calendar, partnerId: court.partner?.id ?? "none" };
  });

  // Chỉ chọn sẵn ô còn trống
  const cell = calendar && date ? calendar.cells[date]?.[String(start)] : undefined;
  const preselected = picked.length
    ? picked
        // Ô vừa giữ ở lịch nhanh hiện "đang giữ" (của chính admin này): vẫn chọn sẵn, tạo đơn sẽ dùng lại ô đã giữ
        .filter((item) => {
          const state = calendar?.cells[item.day]?.[String(item.minute)]?.state;
          return state === "free" || state === "held";
        })
        .map((item) => cellKey(item.day, item.minute))
    : cell?.state === "free" && date
      ? [cellKey(date, start)]
      : [];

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
            Chọn đối tác, chi nhánh, sân rồi bấm các khung giờ cho khách gọi điện hoặc đặt tại quầy.
          </p>
        </div>
      </section>
      <CourtBookingForm
        partners={partners}
        courts={courts.items.map((court) => ({
          id: court.id,
          name: court.name,
          partnerId: court.partner?.id ?? null,
          category: court.category.name,
        }))}
        initial={{
          partnerId,
          courtId: courtId && partnerId ? String(courtId) : "",
          unitId: calendar ? String(calendar.unit.id) : "",
          units,
          calendar,
          cells: preselected,
        }}
      />
    </>
  );
}
