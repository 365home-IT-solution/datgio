"use client";

import { LoaderCircle, Package } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrderBody } from "@/features/account/components/package-purchase";
import { useCustomer } from "@/features/auth/use-account";
import {
  buyPackageOrder,
  loadPackageOrderStatus,
  loadPackagePlans,
} from "@/features/court/actions";
import type { PackageOrder, PlanOnSale } from "@/services/backend/account";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const POLL_MS = 5000;

/**
 * "Mua gói nhiều buổi" ngay trên trang lịch đặt sân (như 365sport): chọn gói đang bán của sân, khách vãng lai nhập họ tên và
 * số điện thoại (gói gắn theo số điện thoại), rồi quét VietQR; gói tự kích hoạt khi tiền về. Không có gói nào đang bán thì
 * không hiện gì.
 */
export function CourtPackageShop({ courtId }: { courtId: number }) {
  const { customer } = useCustomer();
  const [plans, setPlans] = useState<PlanOnSale[]>([]);
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<PackageOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadPackagePlans(courtId).then((result) => {
      if (!cancelled) setPlans(result.ok ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [courtId]);

  // Hỏi lại trạng thái đơn tới khi hết chờ (tiền về thì gói tự kích hoạt)
  const code = order?.status === "pending" ? order.code : null;
  useEffect(() => {
    if (!open || !code) return;
    const timer = setInterval(() => {
      void loadPackageOrderStatus(code, phone).then((result) => {
        if (result.ok) setOrder(result.data);
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [open, code, phone]);

  if (plans.length === 0) return null;

  const buy = async (id: number) => {
    setBusy(true);
    setError("");
    const result = await buyPackageOrder({
      planId: id,
      ...(customer ? {} : { name, phone }),
    }).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không tạo được đơn. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOrder(result.data);
  };

  const buyerPhone = customer?.phone ?? phone;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-full"
        onClick={() => setOpen(true)}
      >
        <Package aria-hidden />
        Mua gói nhiều buổi
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Mua gói nhiều buổi</DialogTitle>
            <DialogDescription>
              Mua một lần, đặt nhiều lần. Gói gắn theo số điện thoại và dùng được khi đặt sân tại
              đây.
            </DialogDescription>
          </DialogHeader>
          {order ? (
            <div className="space-y-3">
              <OrderBody
                order={order}
                onChange={setOrder}
                guestPhone={customer ? undefined : buyerPhone}
              />
              <Button
                type="button"
                variant="outline"
                className="rounded-xl"
                onClick={() => {
                  setOrder(null);
                  setPlanId(null);
                }}
              >
                Chọn gói khác
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-2">
                {plans.map((plan) => (
                  <li key={plan.id}>
                    <label
                      htmlFor={`court-plan-${plan.id}`}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-[:checked]:border-foreground has-[:checked]:bg-muted"
                    >
                      <input
                        id={`court-plan-${plan.id}`}
                        type="radio"
                        name="court-plan"
                        checked={planId === plan.id}
                        onChange={() => setPlanId(plan.id)}
                        className="mt-1"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{plan.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          {plan.sessionsCount} buổi
                          {plan.validityDays ? `, dùng trong ${plan.validityDays} ngày` : ""}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">{money(plan.price)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!customer && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pkg-name">Họ tên</Label>
                    <Input
                      id="pkg-name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      autoComplete="name"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pkg-phone">Số điện thoại</Label>
                    <Input
                      id="pkg-phone"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </div>
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button
                type="button"
                className="h-11 rounded-xl"
                disabled={busy || planId === null}
                onClick={() => planId !== null && void buy(planId)}
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Mua gói và lấy mã QR
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
