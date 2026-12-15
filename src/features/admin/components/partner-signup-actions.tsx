"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import {
  approvePartnerSignup,
  confirmSubscriptionPayment,
  rejectPartnerSignup,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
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
import type {
  PartnerSignup,
  PartnerSignupApproved,
  SubscriptionPayment,
  SubscriptionPlan,
} from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Duyệt hoặc từ chối đăng ký đối tác đang chờ; duyệt xong hiện mật khẩu tạm đúng một lần để admin gửi cho đối tác */
export function SignupActions({
  signup,
  plans,
}: {
  signup: PartnerSignup;
  plans: SubscriptionPlan[];
}) {
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [planId, setPlanId] = useState(
    String(plans.find((p) => p.isDefault)?.id ?? plans[0]?.id ?? ""),
  );
  const [trial, setTrial] = useState("");
  const [reason, setReason] = useState("");
  const [created, setCreated] = useState<PartnerSignupApproved | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (signup.status !== "pending" && !created) return null;

  const submit = async () => {
    setPending(true);
    setError("");
    const result =
      dialog === "approve"
        ? await approvePartnerSignup(
            signup.id,
            planId ? Number(planId) : null,
            trial === "" ? null : Number(trial),
          ).catch(() => null)
        : await rejectPartnerSignup(signup.id, reason).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    if (dialog === "approve") setCreated(result.data as PartnerSignupApproved);
    else setDialog(null);
  };

  return (
    <span className="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => setDialog("reject")}
      >
        Từ chối
      </Button>
      <Button
        type="button"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => setDialog("approve")}
      >
        Duyệt
      </Button>
      <Dialog
        open={dialog !== null}
        onOpenChange={(next) => {
          if (!next) {
            setDialog(null);
            setError("");
          }
        }}
      >
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          {created ? (
            <>
              <DialogHeader>
                <DialogTitle>Đã duyệt {signup.name}</DialogTitle>
                <DialogDescription>
                  Gửi thông tin đăng nhập cho đối tác. Mật khẩu chỉ hiện lần này, không xem lại
                  được.
                </DialogDescription>
              </DialogHeader>
              <dl className="flex flex-col gap-2 rounded-xl border p-4 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Số điện thoại</dt>
                  <dd className="font-medium tabular-nums">{created.phone}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Mật khẩu tạm</dt>
                  <dd className="font-mono font-medium select-all">{created.password}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Dùng thử</dt>
                  <dd>
                    {created.trialMonths > 0
                      ? `${created.planName}, ${created.trialMonths} tháng`
                      : `${created.planName}: không tặng (đã từng dùng thử), cần thanh toán gói`}
                  </dd>
                </div>
              </dl>
              <DialogFooter>
                <Button
                  type="button"
                  className="h-11 rounded-full"
                  onClick={() => {
                    setCreated(null);
                    setDialog(null);
                  }}
                >
                  Đã ghi lại
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialog === "approve" ? "Duyệt đăng ký đối tác" : "Từ chối đăng ký"}
                </DialogTitle>
                <DialogDescription>
                  {signup.name} · {signup.representativeName} · {signup.phone}
                </DialogDescription>
              </DialogHeader>
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                {dialog === "approve" ? (
                  <>
                    <SelectField
                      label="Gói dùng thử"
                      value={planId}
                      onChange={setPlanId}
                      options={plans.map((plan) => ({ value: String(plan.id), label: plan.name }))}
                    />
                    <TextField
                      label="Số tháng dùng thử"
                      inputMode="numeric"
                      value={trial}
                      onChange={(next) => setTrial(next.replace(/\D/g, ""))}
                      hint="Bỏ trống thì theo cấu hình của gói."
                    />
                  </>
                ) : (
                  <TextField
                    label="Lý do từ chối"
                    value={reason}
                    onChange={setReason}
                    maxLength={1000}
                  />
                )}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline" className="h-11 rounded-full">
                      Đóng
                    </Button>
                  </DialogClose>
                  <Button
                    type="submit"
                    disabled={pending}
                    className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
                  >
                    {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                    {dialog === "approve" ? "Duyệt và tạo tài khoản" : "Từ chối"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </span>
  );
}

/** Xác nhận đã nhận phí gói cho giao dịch còn chờ (yêu cầu chưa có phí, hoặc tiền về mà chưa khớp tự động) */
export function PaymentConfirmButton({ payment }: { payment: SubscriptionPayment }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(payment.amount || ""));
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (payment.status !== "pending") return null;

  const submit = async () => {
    setPending(true);
    setError("");
    if (!reference.trim()) {
      setPending(false);
      return setError("Nhập mã giao dịch ngân hàng của khoản tiền đã nhận.");
    }
    const result = await confirmSubscriptionPayment(
      payment.id,
      Number(amount) || 0,
      reference.trim(),
    ).catch(() => null);
    setPending(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <>
      <Button type="button" className="h-9 rounded-full px-3 text-sm" onClick={() => setOpen(true)}>
        Đã nhận tiền
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          <DialogHeader>
            <DialogTitle>Xác nhận đã nhận phí gói</DialogTitle>
            <DialogDescription>
              {payment.partnerName} · {payment.planName} · {payment.months} tháng · mã{" "}
              {payment.code}
              {payment.amount > 0 ? ` · cần ${money(payment.amount)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextField
              label="Số tiền đã nhận (₫)"
              inputMode="numeric"
              value={amount}
              onChange={(next) => setAmount(next.replace(/\D/g, ""))}
            />
            <TextField
              label="Mã giao dịch ngân hàng"
              value={reference}
              onChange={setReference}
              maxLength={120}
              hint="Mã ghi trên sao kê hoặc tin nhắn ngân hàng. Mỗi mã chỉ dùng được một lần."
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-full"
                onClick={() => setOpen(false)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                Gia hạn cho đối tác
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
