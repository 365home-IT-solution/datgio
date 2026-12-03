"use client";

import { LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  cancelSubscriptionPayment,
  checkoutSubscription,
  loadSubscription,
} from "@/features/partner/subscription-actions";
import type { PartnerSubscriptionInfo, SubscriptionPayment } from "@/types/admin";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";

const STATE = {
  trial: "Đang dùng thử",
  active: "Đang hoạt động",
  expired: "Đã hết hạn",
  cancelled: "Đã huỷ",
} as const;
const PAYMENT = {
  pending: "Chờ thanh toán",
  paid: "Đã trả",
  cancelled: "Đã huỷ",
  expired: "Hết hạn",
} as const;

/**
 * Gói dịch vụ của đối tác: gói và hạn dùng hiện tại, chọn số kỳ để gia hạn bằng chuyển khoản (mã VietQR, tiền về đúng
 * số là tự gia hạn) và lịch sử giao dịch. Hết hạn thì các tính năng khác bị khoá cho tới khi thanh toán.
 */
export function SubscriptionSection() {
  const [info, setInfo] = useState<PartnerSubscriptionInfo | null>(null);
  const [error, setError] = useState("");
  const [planId, setPlanId] = useState(0);
  const [periods, setPeriods] = useState(1);
  const [pending, setPending] = useState(false);
  const [active, setActive] = useState<SubscriptionPayment | null>(null);

  const apply = useCallback((result: Awaited<ReturnType<typeof loadSubscription>> | null) => {
    if (!result) return setError("Không tải được gói dịch vụ.");
    if (!result.ok) return setError(result.message);
    setError("");
    setInfo(result.data);
    setPlanId(
      (current) => current || result.data.subscription?.plan.id || result.data.plans[0]?.id || 0,
    );
    setActive(
      result.data.payments.find((item) => item.status === "pending" && item.transfer) ?? null,
    );
  }, []);
  const reload = useCallback(
    () =>
      loadSubscription()
        .catch(() => null)
        .then(apply),
    [apply],
  );

  useEffect(() => {
    void loadSubscription()
      .catch(() => null)
      .then(apply);
  }, [apply]);

  // Đang có giao dịch chờ: kiểm tra lại mỗi 10 giây để thấy gói được gia hạn khi tiền về
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void reload(), 10_000);
    return () => clearInterval(timer);
  }, [active, reload]);

  const checkout = async () => {
    setPending(true);
    setError("");
    const result = await checkoutSubscription(planId, periods).catch(() => null);
    setPending(false);
    if (!result) return setError("Không tạo được giao dịch. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    await reload();
  };

  const cancel = async (id: number) => {
    setPending(true);
    const result = await cancelSubscriptionPayment(id).catch(() => null);
    setPending(false);
    if (result && !result.ok) setError(result.message);
    await reload();
  };

  const sub = info?.subscription ?? null;
  const plan = info?.plans.find((item) => item.id === planId);
  const choice = plan?.periods.find((item) => item.periods === periods);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="subscription">
      <div className="flex flex-col gap-1">
        <h2 id="subscription" className="text-2xl font-semibold tracking-tight">
          Gói dịch vụ
        </h2>
        <p className="text-muted-foreground">
          Phí sử dụng nền tảng theo kỳ. Hết hạn mà chưa gia hạn thì tài khoản bị khoá các tính năng.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!info ? (
        !error && <p className="text-sm text-muted-foreground">Đang tải...</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm">
            {sub ? (
              <>
                <div>
                  <p className="font-medium">{sub.plan.name}</p>
                  <p className="text-muted-foreground">
                    {STATE[sub.state]}
                    {sub.expiresAt
                      ? ` · hạn ${date(sub.expiresAt)}${
                          sub.state !== "expired" && sub.daysLeft !== null
                            ? ` (còn ${Math.max(sub.daysLeft, 0)} ngày)`
                            : ""
                        }`
                      : " · không giới hạn"}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Tài khoản chưa đăng ký gói dịch vụ nào.</p>
            )}
          </div>

          {info.plans.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border p-4">
              <p className="font-medium">Gia hạn</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn gói">
                {info.plans.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant={item.id === planId ? "default" : "outline"}
                    aria-pressed={item.id === planId}
                    className="rounded-full"
                    onClick={() => setPlanId(item.id)}
                  >
                    {item.name}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Số kỳ">
                {(plan?.periods ?? []).map((item) => (
                  <Button
                    key={item.periods}
                    type="button"
                    variant={item.periods === periods ? "default" : "outline"}
                    aria-pressed={item.periods === periods}
                    className="rounded-full"
                    onClick={() => setPeriods(item.periods)}
                  >
                    {item.months} tháng
                    {item.discountPercent > 0 ? ` (−${item.discountPercent}%)` : ""}
                  </Button>
                ))}
              </div>
              {choice && (
                <p className="text-sm text-muted-foreground">
                  {choice.amountVnd > 0
                    ? `Thanh toán ${money(choice.amountVnd)} cho ${choice.months} tháng.`
                    : "Gói chưa có phí: gửi yêu cầu, công ty sẽ báo số tiền và xác nhận."}
                </p>
              )}
              <Button
                type="button"
                className="self-start rounded-full"
                disabled={pending || !planId}
                onClick={() => void checkout()}
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Tạo mã thanh toán
              </Button>
            </div>
          )}

          {active?.transfer && (
            <div className="flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element -- ảnh QR từ VietQR, kích thước cố định */}
              <img
                src={active.transfer.qrUrl}
                alt={`Mã QR chuyển khoản ${money(active.transfer.amount)}`}
                width={180}
                height={180}
                className="size-44 shrink-0 rounded-xl border"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium">Chuyển khoản {money(active.transfer.amount)}</p>
                <p>
                  {active.transfer.bankName ?? active.transfer.bankBin} ·{" "}
                  <span className="tabular-nums">{active.transfer.accountNumber}</span>
                </p>
                <p>Chủ tài khoản: {active.transfer.accountHolder}</p>
                <p>
                  Nội dung: <span className="font-mono font-medium">{active.transfer.content}</span>
                </p>
                <p className="text-muted-foreground">
                  Chuyển đúng số tiền và nội dung, gói được gia hạn tự động trong ít phút.
                  {active.dueBy ? ` Hạn thanh toán ${date(active.dueBy)}.` : ""}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-1 self-start rounded-full"
                  disabled={pending}
                  onClick={() => void cancel(active.id)}
                >
                  Huỷ giao dịch
                </Button>
              </div>
            </div>
          )}

          {info.payments.length > 0 && (
            <ul className="divide-y rounded-2xl border">
              {info.payments.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {item.planName} · {item.months} tháng
                    </p>
                    <p className="text-muted-foreground tabular-nums">
                      {item.code} · {date(item.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums">
                      {item.amount > 0 ? money(item.amount) : "Chờ báo giá"}
                    </p>
                    <p className="text-xs text-muted-foreground">{PAYMENT[item.status]}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
