import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { FilterPill } from "@/features/admin/components/filter-pill";
import {
  EmptyRows,
  Initial,
  ListCard,
  StatusPill,
  TableHead,
  TableRow,
} from "@/features/admin/components/list-ui";
import { formatMoney } from "@/features/admin/format";
import { loadCoaches } from "@/features/coach/load";

export const metadata: Metadata = { title: "Huấn luyện viên" };

const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_9rem_6rem_8rem]";
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Huấn luyện viên của từng chi nhánh, khách thuê theo giờ khi đặt sân (như CoachResource của 365sport) */
export default async function CoachesPage({ searchParams }: PageProps<"/admin/coaches">) {
  const params = await searchParams;
  const active = one(params.active) === "0" ? "0" : undefined;
  const { items } = await loadCoaches((api, token) => api.list(token, { active }));
  const link = (next?: "0") =>
    next ? `${routes.adminCoaches}?active=${next}` : routes.adminCoaches;

  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-background p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">Huấn luyện viên</h1>
          <p className="text-sm text-muted-foreground">
            Khách chọn huấn luyện viên của chi nhánh khi đặt sân, tiền thuê tính theo giờ và nằm
            trong tổng đơn.
          </p>
        </div>
        <Button
          asChild
          className="h-11 rounded-full bg-foreground px-5 text-sm text-background hover:bg-foreground/90"
        >
          <Link prefetch={false} href={routes.adminCoachNew}>
            <Plus aria-hidden />
            Thêm huấn luyện viên
          </Link>
        </Button>
      </section>

      <ListCard
        label="Danh sách huấn luyện viên"
        toolbar={
          <FilterPill
            label="Trạng thái"
            options={[
              { label: "Tất cả", href: link(), active: !active },
              { label: "Ngừng hoạt động", href: link("0"), active: active === "0" },
            ]}
          />
        }
      >
        <TableHead
          cols={COLS}
          labels={["Huấn luyện viên", "Chi nhánh", "Giá theo giờ", "Số đơn", "Trạng thái"]}
        />
        {items.length === 0 ? (
          <EmptyRows>Chưa có huấn luyện viên nào.</EmptyRows>
        ) : (
          items.map((coach) => (
            <TableRow key={coach.id} cols={COLS} href={routes.adminCoach(coach.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Initial name={coach.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{coach.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {coach.specialties ?? coach.phone ?? "Chưa có chuyên môn"}
                  </span>
                </span>
              </span>
              <span className="hidden min-w-0 truncate text-sm md:block">{coach.courtName}</span>
              <span className="hidden text-sm tabular-nums md:block">
                {formatMoney(coach.hourlyRate)}
              </span>
              <span className="hidden text-sm tabular-nums md:block">{coach.bookingCount}</span>
              <span>
                <StatusPill tone={coach.isActive ? "good" : "neutral"}>
                  {coach.isActive ? "Hoạt động" : "Ngừng"}
                </StatusPill>
              </span>
            </TableRow>
          ))
        )}
      </ListCard>
    </>
  );
}
