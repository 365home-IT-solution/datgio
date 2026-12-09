import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { routes } from "@/constants/routes";
import { loadAdmin } from "@/features/admin/admin-api";
import { BookingForm } from "@/features/admin/components/booking-form";

export const metadata: Metadata = { title: "Tạo booking" };

/** Tạo booking thủ công cho khách gọi điện hoặc đặt tại quầy */
export default async function NewBookingPage() {
  const rooms = await loadAdmin((api, token) => api.rooms(token, { status: "active", limit: 100 }));

  return (
    <>
      <section className="flex items-center gap-3 rounded-3xl bg-background p-5">
        <Link
          prefetch={false}
          href={routes.adminBookings}
          aria-label="Về danh sách đặt phòng"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">Tạo booking</h1>
          <p className="text-sm text-muted-foreground">
            Nhập đặt phòng cho khách gọi điện hoặc đặt tại quầy.
          </p>
        </div>
      </section>
      <BookingForm
        rooms={rooms.items.map((room) => ({
          id: room.id,
          name: room.name,
          branch: room.branch?.name ?? null,
          branchId: room.branch?.id ?? null,
          price: room.price,
        }))}
      />
    </>
  );
}
