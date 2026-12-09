import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DragScrollRow } from "@/components/site/drag-scroll-row";
import { routes } from "@/constants/routes";
import { addDays, formatDay, todayVietnam } from "@/features/admin/court-booking";
import { CounterBookingForm } from "@/features/partner/portal/counter-booking-form";
import { loadPortal } from "@/features/partner/portal/load";
import { PortalPage } from "@/features/partner/portal/portal-page";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tạo đơn tại quầy" };

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

async function NewBooking({
  searchParams,
}: Pick<PageProps<"/partner/bookings/new">, "searchParams">) {
  const params = await searchParams;
  await connection();
  const today = todayVietnam();
  const asked = one(params.date) ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= today ? asked : today;
  const result = await loadPortal(async (api, token) => {
    const courts = (await api.courts(token)).items.filter((item) => item.isActive);
    const court = courts.find((item) => item.id === Number(one(params.court))) ?? courts[0];
    return { courts, court, grid: court ? await api.calendar(token, court.id, date) : null };
  });
  if (result.locked) return <PortalPage title="Tạo đơn tại quầy" locked />;
  const { courts, court, grid } = result.data;
  const link = (courtId: number, day: string) =>
    `${routes.partnerNewBooking}?court=${courtId}&date=${day}`;

  return (
    <PortalPage
      title="Tạo đơn tại quầy"
      description="Cho khách đến trực tiếp hoặc đặt qua điện thoại."
    >
      {!court || !grid ? (
        <p className="rounded-2xl border p-6 text-muted-foreground">
          Chưa có sân nào đang hiển thị.
        </p>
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
            {date > today && (
              <Link prefetch={false} href={link(court.id, addDays(date, -1))} className="underline">
                Trước
              </Link>
            )}
            <strong>{formatDay(date)}</strong>
            <Link prefetch={false} href={link(court.id, addDays(date, 1))} className="underline">
              Sau
            </Link>
          </div>
          <CounterBookingForm
            key={`${court.id}-${date}`}
            courtId={court.id}
            date={date}
            grid={grid}
          />
        </>
      )}
    </PortalPage>
  );
}

export default function Page({ searchParams }: PageProps<"/partner/bookings/new">) {
  return (
    <Suspense fallback={<div className="h-64" aria-hidden />}>
      <NewBooking searchParams={searchParams} />
    </Suspense>
  );
}
