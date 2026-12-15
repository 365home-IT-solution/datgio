"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { assignCouponToCustomers, restoreCustomer } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";
import { Initial, StatusPill } from "@/features/admin/components/list-ui";
import { SelectField } from "@/features/admin/components/form-fields";
import { formatDateTime, formatMoney } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/phone";
import type { AdminCustomer } from "@/types/admin";

/** Cột: ô chọn, khách, số đơn, chi tiêu, không đến sân, ngày tham gia, trạng thái */
const COLS =
  "md:grid-cols-[2rem_minmax(0,1.6fr)_5rem_minmax(0,1fr)_6rem_minmax(0,1fr)_minmax(0,1fr)]";
const ROW =
  "relative grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl px-3 py-3.5 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border/70 last:after:hidden md:px-4";

type CouponOption = { id: number; code: string; name: string };

/**
 * Danh sách khách có ô chọn nhiều dòng; chọn xong gán một mã giảm giá cho tất cả khách đã chọn
 * (chỉ những khách được gán mới dùng được mã).
 */
export function CustomerList({
  customers,
  coupons,
}: {
  customers: AdminCustomer[];
  coupons: CouponOption[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [couponId, setCouponId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const allIds = customers.map((customer) => customer.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => selected.includes(id));
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );

  const assign = async () => {
    if (!couponId) return setError("Chọn mã giảm giá.");
    setPending(true);
    setError("");
    const result = await assignCouponToCustomers(Number(couponId), selected).catch(() => null);
    setPending(false);
    if (!result) return setError("Không gán được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setDone(
      `Đã gán cho ${result.data.assigned} khách${result.data.skipped ? `, ${result.data.skipped} khách đã có mã từ trước` : ""}.`,
    );
    setOpen(false);
    setSelected([]);
    setCouponId("");
    router.refresh();
  };

  return (
    <>
      <div
        className={cn(
          "hidden items-center gap-4 rounded-2xl bg-muted/70 px-4 py-3 text-[13px] text-muted-foreground md:grid",
          COLS,
        )}
      >
        <Checkbox
          aria-label="Chọn tất cả khách trong trang"
          checked={allChecked}
          onCheckedChange={(checked) => setSelected(checked === true ? allIds : [])}
        />
        {["Khách", "Số đơn", "Tổng chi tiêu", "Không đến sân", "Tham gia", "Trạng thái"].map(
          (label) => (
            <span key={label} className="truncate">
              {label}
            </span>
          ),
        )}
      </div>

      {(selected.length > 0 || done) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3 text-sm">
          <span>{selected.length > 0 ? `Đã chọn ${selected.length} khách` : done}</span>
          {selected.length > 0 && (
            <Button
              type="button"
              className="h-9 rounded-full px-4"
              onClick={() => {
                setDone("");
                setOpen(true);
              }}
            >
              Gán mã giảm giá
            </Button>
          )}
        </div>
      )}

      {customers.map((customer) => {
        const active = customer.status === "active";
        const deleted = customer.deletedAt !== null;
        return (
          <div key={customer.id} className={cn(ROW, COLS, "hover:bg-muted/70")}>
            <Checkbox
              aria-label={`Chọn ${customer.name ?? customer.phone}`}
              checked={selected.includes(customer.id)}
              onCheckedChange={() => toggle(customer.id)}
            />
            <Link
              prefetch={false}
              href={routes.adminCustomer(customer.id)}
              // Khách đã xoá không có hồ sơ để mở: chỉ khôi phục được
              className={cn(
                "flex min-w-0 items-center gap-3 after:absolute after:inset-0 md:after:left-12",
                deleted && "pointer-events-none after:hidden",
              )}
              aria-disabled={deleted || undefined}
              tabIndex={deleted ? -1 : undefined}
            >
              <Initial name={customer.name ?? customer.phone} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {customer.name ?? "Chưa có tên"}
                </span>
                <span className="block truncate text-xs text-muted-foreground tabular-nums">
                  {formatPhone(customer.phone)}
                  <span className="md:hidden"> · {customer.bookingCount} đơn</span>
                </span>
              </span>
            </Link>
            <span className="hidden text-sm tabular-nums md:block">{customer.bookingCount}</span>
            <span className="hidden text-sm tabular-nums md:block">
              {formatMoney(customer.totalSpending)}
            </span>
            <span className="hidden text-sm tabular-nums md:block">{customer.noShowCount}</span>
            <span className="hidden text-sm text-muted-foreground tabular-nums md:block">
              {formatDateTime(customer.createdAt)}
            </span>
            <span className="flex flex-wrap items-center justify-end gap-1.5 md:justify-start">
              {deleted ? (
                <>
                  <StatusPill tone="bad">Đã xoá</StatusPill>
                  <RestoreButton customer={customer} />
                </>
              ) : (
                <StatusPill tone={active ? "good" : "bad"}>
                  {active ? "Hoạt động" : "Bị khoá"}
                </StatusPill>
              )}
            </span>
          </div>
        );
      })}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Gán mã giảm giá cho {selected.length} khách</DialogTitle>
            <DialogDescription>
              Mã chỉ dùng được với những khách được gán. Khách đã có mã từ trước được bỏ qua.
            </DialogDescription>
          </DialogHeader>
          <SelectField
            label="Mã giảm giá"
            value={couponId}
            onChange={setCouponId}
            placeholder="Chọn mã"
            options={coupons.map((coupon) => ({
              value: String(coupon.id),
              label: `${coupon.code} - ${coupon.name}`,
            }))}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Huỷ
              </Button>
            </DialogClose>
            <Button type="button" className="rounded-full" disabled={pending} onClick={assign}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Gán mã
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Khôi phục một khách đã xoá (bỏ dấu xoá mềm, giữ nguyên hồ sơ, điểm, hạng và đơn) */
function RestoreButton({ customer }: { customer: AdminCustomer }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const restore = async () => {
    setPending(true);
    setError("");
    const result = await restoreCustomer(customer.id).catch(() => null);
    setPending(false);
    if (!result) return setError("Không khôi phục được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.refresh();
  };
  return (
    <span className="relative z-10 flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-8 rounded-full px-3 text-xs"
        disabled={pending}
        onClick={() => void restore()}
        aria-label={`Khôi phục ${customer.name ?? customer.phone}`}
      >
        Khôi phục
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
