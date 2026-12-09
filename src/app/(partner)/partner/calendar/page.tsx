import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { routes } from "@/constants/routes";
import { addDays, formatDay, formatMinute, todayVietnam } from "@/features/admin/court-booking";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Lịch sân" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function Calendar({ searchParams }: Pick<PageProps<"/partner/calendar">, "searchParams">) {
  const params = await searchParams;
  await connection();
  const today = todayVietnam();
  const asked = one(params.date) ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today;
  const result = await loadPortal(async (api, token) => {
    const courts = (await api.courts(token)).items;
    const court = courts.find((item) => item.id === Number(one(params.court))) ?? courts[0];
    return { courts, court, grid: court ? await api.calendar(token, court.id, date) : null };
  });
  if (result.locked) return <PortalPage title="Lịch sân" locked />;
  const { courts, court, grid } = result.data;
  const link = (courtId: number, day: string) =>
    `${routes.partnerCalendar}?court=${courtId}&date=${day}`;

  return (
    <PortalPage title="Lịch sân" description="Ô có tên là đã có khách, ô trắng là còn trống.">
      {!court || !grid ? (
        <p className="rounded-2xl border p-6 text-muted-foreground">Chưa có sân nào.</p>
      ) : (
        <>
          <DragScrollRow label="Chọn sân">
            {courts.map((item) => (
              <Link
                key={item.id}
                prefetch={false}
                href={link(item.id, date)}
                aria-current={item.id === court.id ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium",
                  item.id === court.id && "border-primary bg-primary text-primary-foreground",
                )}
              >
                {item.name}
              </Link>
            ))}
          </DragScrollRow>
          <div className="flex items-center justify-center gap-3 text-sm">
            <Link prefetch={false} href={link(court.id, addDays(date, -1))} className="underline">
              Trước
            </Link>
            <strong>{formatDay(date)}</strong>
            <Link prefetch={false} href={link(court.id, addDays(date, 1))} className="underline">
              Sau
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {grid.units.map((unit) => (
              <section key={unit.id} className="rounded-2xl border bg-card p-3">
                <h2 className="mb-2 font-semibold">{unit.name}</h2>
                <ul className="space-y-1 text-sm">
                  {unit.cells.map((cell) => {
                    const booking = grid.bookings.find(
                      (item) =>
                        item.unitId === unit.id &&
                        item.startMinute < cell.end &&
                        item.endMinute > cell.start,
                    );
                    return (
                      <li
                        key={`${cell.start}-${cell.end}`}
                        className={cn(
                          "flex justify-between gap-2 rounded-lg border px-3 py-1.5",
                          booking && "border-primary bg-primary/10 font-medium",
                          !booking && cell.state === "past" && "bg-muted text-muted-foreground",
                          !booking && cell.state === "blocked" && "bg-muted",
                        )}
                      >
                        <span className="tabular-nums">
                          {formatMinute(cell.start)} - {formatMinute(cell.end)}
                        </span>
                        <span className="truncate">
                          {booking
                            ? booking.buyerName
                            : cell.state === "blocked"
                              ? "Khoá"
                              : cell.state === "held"
                                ? "Đang giữ"
                                : ""}
                        </span>
                      </li>
                    );
                  })}
                  {unit.cells.length === 0 && (
                    <li className="text-muted-foreground">Không có khung giờ.</li>
                  )}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </PortalPage>
  );
}

export default function Page({ searchParams }: PageProps<"/partner/calendar">) {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}
