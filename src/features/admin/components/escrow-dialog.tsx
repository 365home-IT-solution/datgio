"use client";

import { Landmark, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { escrowAction, getEscrow, saveEscrowSettings } from "@/app/admin/actions";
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
import { formatDateTime, formatMoney } from "@/features/admin/format";
import type { EscrowDeduction, EscrowDetail, EscrowOverviewItem } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const TYPES = [
  { value: "damage", label: "Hư hỏng, thiệt hại" },
  { value: "penalty", label: "Phạt vi phạm" },
  { value: "refund_advance", label: "Ứng hoàn tiền cho khách" },
  { value: "other", label: "Khác" },
];
const STATUS: Record<EscrowDeduction["status"], string> = {
  pending: "Chờ phản hồi",
  disputed: "Đang khiếu nại",
  applied: "Đã trừ",
  waived: "Đã miễn",
  cancelled: "Đã huỷ",
  reversed: "Đã hoàn lại",
};
const ENTRY: Record<string, string> = {
  deposit: "Nạp",
  deduction: "Trừ",
  adjustment: "Điều chỉnh",
  reversal: "Hoàn lại",
};

const num = (value: string) => {
  const clean = value.replace(/[^\d-]/g, "");
  return clean === "" || clean === "-" ? null : Number(clean);
};
/** Ô nhập "yyyy-MM-dd" -> thời điểm đầu ngày giờ Việt Nam (null nếu trống) */
const toIso = (value: string) => (value ? new Date(`${value}T00:00:00+07:00`).toISOString() : null);
const toDay = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso))
    : "";

/** Ký quỹ của một đối tác: cài đặt mức tối thiểu, nạp, điều chỉnh, khoản trừ và khiếu nại, sổ biến động */
export function EscrowDialog({ partner }: { partner: EscrowOverviewItem }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<EscrowDetail | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState({ min: "", from: "", due: "" });
  const [deposit, setDeposit] = useState({ amount: "", ref: "" });
  const [adjust, setAdjust] = useState({ amount: "", reason: "" });
  const [ded, setDed] = useState({
    type: "penalty",
    amount: "",
    reason: "",
    orderCode: "",
    hours: "72",
    urgent: false,
  });
  const [text, setText] = useState<Record<number, string>>({});
  const [final, setFinal] = useState<Record<number, string>>({});

  const apply = (detail: EscrowDetail) => {
    setData(detail);
    setCfg({
      min: detail.settings.minAmount === null ? "" : String(detail.settings.minAmount),
      from: toDay(detail.settings.enforcedFrom),
      due: toDay(detail.settings.topupDueAt),
    });
  };

  const load = async () => {
    const result = await getEscrow(partner.id).catch(() => null);
    if (result?.ok) apply(result.data);
    else setError(result && !result.ok ? result.message : "Không tải được ký quỹ.");
  };

  const act = async (call: () => Promise<Result<EscrowDetail>>, done?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await call().catch(() => null);
    setBusy(false);
    if (!result) return (setError("Không thực hiện được. Vui lòng thử lại."), false);
    if (!result.ok) return (setError(result.message), false);
    apply(result.data);
    if (done) setNotice(done);
    return true;
  };

  const small = "h-8 rounded-full px-3 text-xs";
  const s = data?.settings;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Ký quỹ của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          setError("");
          setNotice("");
          void load();
        }}
      >
        <Landmark aria-hidden />
        Quản lý
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>Ký quỹ của đối tác</DialogTitle>
            <DialogDescription>
              {partner.name} · số dư luôn bằng tổng sổ biến động, mọi thay đổi đều có dòng sổ.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && <p className="text-sm text-muted-foreground">{notice}</p>}

          {s && (
            <dl className="grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Số dư</dt>
                <dd className="text-lg font-semibold tabular-nums">{formatMoney(s.balance)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Mức tối thiểu</dt>
                <dd className="font-medium tabular-nums">
                  {s.minAmount === null ? "Chưa đặt" : formatMoney(s.minAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tình trạng</dt>
                <dd className="font-medium">
                  {s.terminatedAt
                    ? "Đã chấm dứt"
                    : s.suspendedAt
                      ? `Tạm ngưng từ ${formatDateTime(s.suspendedAt)}`
                      : s.shortfall > 0
                        ? `Thiếu ${formatMoney(s.shortfall)}`
                        : "Bình thường"}
                </dd>
              </div>
            </dl>
          )}

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void act(
                () =>
                  saveEscrowSettings(partner.id, {
                    minAmount: num(cfg.min),
                    enforcedFrom: toIso(cfg.from),
                    topupDueAt: toIso(cfg.due),
                  }),
                "Đã lưu cài đặt.",
              );
            }}
          >
            <h3 className="text-sm font-semibold">Cài đặt</h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Mức tối thiểu (đ)"
                inputMode="numeric"
                value={cfg.min}
                onChange={(min) => setCfg((f) => ({ ...f, min }))}
              />
              <TextField
                label="Áp dụng từ (YYYY-MM-DD)"
                value={cfg.from}
                onChange={(from) => setCfg((f) => ({ ...f, from }))}
              />
              <TextField
                label="Hạn bổ sung (YYYY-MM-DD)"
                value={cfg.due}
                onChange={(due) => setCfg((f) => ({ ...f, due }))}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {s?.terminatedAt ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="h-10 rounded-full"
                  onClick={() => void act(() => escrowAction(partner.id, { type: "reopen" }))}
                >
                  Mở lại ký quỹ
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="h-10 rounded-full"
                  onClick={() => {
                    if (window.confirm("Chấm dứt ký quỹ của đối tác này?")) {
                      void act(() => escrowAction(partner.id, { type: "terminate" }));
                    }
                  }}
                >
                  Chấm dứt ký quỹ
                </Button>
              )}
              <Button
                type="submit"
                disabled={busy}
                className="h-10 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu cài đặt
              </Button>
            </div>
          </form>

          <div className="grid gap-4 sm:grid-cols-2">
            <form
              className="flex flex-col gap-3 rounded-xl border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void act(
                  () =>
                    escrowAction(partner.id, {
                      type: "deposit",
                      input: { amount: num(deposit.amount), bankReference: deposit.ref },
                    }),
                  "Đã ghi nhận nạp tiền.",
                ).then((ok) => ok && setDeposit({ amount: "", ref: "" }));
              }}
            >
              <h3 className="text-sm font-semibold">Ghi nhận nạp ký quỹ</h3>
              <TextField
                label="Số tiền (đ)"
                inputMode="numeric"
                value={deposit.amount}
                onChange={(amount) => setDeposit((f) => ({ ...f, amount }))}
              />
              <TextField
                label="Mã giao dịch ngân hàng"
                value={deposit.ref}
                onChange={(ref) => setDeposit((f) => ({ ...f, ref }))}
              />
              <Button type="submit" disabled={busy} variant="outline" className="h-9 rounded-full">
                Ghi nhận nạp
              </Button>
            </form>
            <form
              className="flex flex-col gap-3 rounded-xl border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void act(
                  () =>
                    escrowAction(partner.id, {
                      type: "adjust",
                      input: { amount: num(adjust.amount), reason: adjust.reason },
                    }),
                  "Đã điều chỉnh số dư.",
                ).then((ok) => ok && setAdjust({ amount: "", reason: "" }));
              }}
            >
              <h3 className="text-sm font-semibold">Điều chỉnh số dư (+/-)</h3>
              <TextField
                label="Số tiền (đ, số âm để trừ)"
                inputMode="numeric"
                value={adjust.amount}
                onChange={(amount) => setAdjust((f) => ({ ...f, amount }))}
              />
              <TextField
                label="Lý do"
                value={adjust.reason}
                onChange={(reason) => setAdjust((f) => ({ ...f, reason }))}
              />
              <Button type="submit" disabled={busy} variant="outline" className="h-9 rounded-full">
                Điều chỉnh
              </Button>
            </form>
          </div>

          <h3 className="text-sm font-semibold">Khoản trừ</h3>
          <ul className="flex flex-col divide-y rounded-xl border">
            {data?.deductions.map((d) => {
              const open = d.status === "pending" || d.status === "disputed";
              return (
                <li key={d.id} className="flex flex-col gap-2 px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {d.caseCode} · {TYPES.find((t) => t.value === d.type)?.label ?? d.type} ·{" "}
                      {formatMoney(d.amount)}
                      {d.finalAmount !== null && d.finalAmount !== d.amount
                        ? ` → ${formatMoney(d.finalAmount)}`
                        : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">{STATUS[d.status]}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {d.reason}
                    {d.orderCode ? ` · đơn ${d.orderCode}` : ""}
                    {d.status === "pending" && d.respondBy
                      ? ` · hạn phản hồi ${formatDateTime(d.respondBy)}`
                      : ""}
                  </p>
                  {d.disputeReason && <p className="text-xs">Khiếu nại: {d.disputeReason}</p>}
                  {d.resolutionNote && (
                    <p className="text-xs text-muted-foreground">Xử lý: {d.resolutionNote}</p>
                  )}
                  {d.status === "pending" && (
                    <div className="flex flex-wrap items-end gap-2">
                      <TextField
                        label="Lý do khiếu nại của đối tác"
                        className="min-w-48 flex-1"
                        value={text[d.id] ?? ""}
                        onChange={(v) => setText((t) => ({ ...t, [d.id]: v }))}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy || !(text[d.id] ?? "").trim()}
                        className={small}
                        onClick={() =>
                          void act(() =>
                            escrowAction(partner.id, {
                              type: "dispute",
                              deductionId: d.id,
                              input: { reason: text[d.id] },
                            }),
                          )
                        }
                      >
                        Ghi nhận khiếu nại
                      </Button>
                      <Button
                        type="button"
                        disabled={busy}
                        className={`${small} bg-foreground text-background hover:bg-foreground/90`}
                        onClick={() => {
                          const early = d.respondBy && new Date(d.respondBy) > new Date();
                          if (
                            early &&
                            !window.confirm("Chưa hết hạn phản hồi. Đối tác đã đồng ý bị trừ?")
                          ) {
                            return;
                          }
                          void act(
                            () =>
                              escrowAction(partner.id, {
                                type: "apply",
                                deductionId: d.id,
                                input: { force: Boolean(early) },
                              }),
                            "Đã trừ ký quỹ.",
                          );
                        }}
                      >
                        Áp dụng trừ
                      </Button>
                    </div>
                  )}
                  {d.status === "disputed" && (
                    <div className="flex flex-wrap items-end gap-2">
                      <TextField
                        label="Số tiền sau giảm (đ)"
                        inputMode="numeric"
                        className="w-40"
                        value={final[d.id] ?? ""}
                        onChange={(v) => setFinal((t) => ({ ...t, [d.id]: v }))}
                      />
                      <TextField
                        label="Ghi chú xử lý"
                        className="min-w-40 flex-1"
                        value={text[d.id] ?? ""}
                        onChange={(v) => setText((t) => ({ ...t, [d.id]: v }))}
                      />
                      {(
                        [
                          ["upheld", "Giữ nguyên"],
                          ["reduced", "Giảm"],
                          ["waived", "Miễn"],
                        ] as const
                      ).map(([resolution, label]) => (
                        <Button
                          key={resolution}
                          type="button"
                          variant="outline"
                          disabled={busy || (resolution === "reduced" && !num(final[d.id] ?? ""))}
                          className={small}
                          onClick={() =>
                            void act(() =>
                              escrowAction(partner.id, {
                                type: "resolve",
                                deductionId: d.id,
                                input: {
                                  resolution,
                                  finalAmount:
                                    resolution === "reduced" ? num(final[d.id] ?? "") : null,
                                  note: text[d.id] ?? "",
                                },
                              }),
                            )
                          }
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  )}
                  {open && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      className={`${small} self-start`}
                      onClick={() =>
                        void act(() =>
                          escrowAction(partner.id, { type: "cancel", deductionId: d.id }),
                        )
                      }
                    >
                      Huỷ khoản trừ
                    </Button>
                  )}
                  {d.status === "applied" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      className={`${small} self-start`}
                      onClick={() => {
                        const reason = window.prompt("Lý do hoàn lại khoản đã trừ?");
                        if (!reason?.trim()) return;
                        void act(
                          () =>
                            escrowAction(partner.id, {
                              type: "reverse",
                              deductionId: d.id,
                              input: { reason },
                            }),
                          "Đã hoàn lại khoản trừ.",
                        );
                      }}
                    >
                      Hoàn lại khoản đã trừ
                    </Button>
                  )}
                </li>
              );
            })}
            {data?.deductions.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">Chưa có khoản trừ nào.</li>
            )}
          </ul>

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void act(
                () =>
                  escrowAction(partner.id, {
                    type: "deduction",
                    input: {
                      type: ded.type,
                      amount: num(ded.amount),
                      reason: ded.reason,
                      orderCode: ded.orderCode,
                      isUrgent: ded.urgent,
                      respondHours: Number(ded.hours) || 0,
                    },
                  }),
                "Đã lập khoản trừ, chờ đối tác phản hồi.",
              ).then(
                (ok) =>
                  ok &&
                  setDed({
                    type: "penalty",
                    amount: "",
                    reason: "",
                    orderCode: "",
                    hours: "72",
                    urgent: false,
                  }),
              );
            }}
          >
            <h3 className="text-sm font-semibold">Lập khoản trừ mới</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Loại"
                value={ded.type}
                options={TYPES}
                onChange={(type) => setDed((f) => ({ ...f, type }))}
              />
              <TextField
                label="Số tiền (đ)"
                inputMode="numeric"
                value={ded.amount}
                onChange={(amount) => setDed((f) => ({ ...f, amount }))}
              />
              <TextField
                label="Mã đơn liên quan (nếu có)"
                value={ded.orderCode}
                onChange={(orderCode) => setDed((f) => ({ ...f, orderCode }))}
              />
              <TextField
                label="Hạn phản hồi (giờ)"
                inputMode="numeric"
                value={ded.hours}
                onChange={(hours) => setDed((f) => ({ ...f, hours }))}
              />
            </div>
            <TextField
              label="Lý do"
              value={ded.reason}
              onChange={(reason) => setDed((f) => ({ ...f, reason }))}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={ded.urgent}
                onChange={(event) => setDed((f) => ({ ...f, urgent: event.target.checked }))}
              />
              Khẩn cấp
            </label>
            <Button
              type="submit"
              disabled={busy}
              className="h-10 self-end rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              Lập khoản trừ
            </Button>
          </form>

          <h3 className="text-sm font-semibold">Sổ biến động</h3>
          <ul className="flex flex-col divide-y rounded-xl border">
            {data?.entries.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-medium">{ENTRY[e.type] ?? e.type}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {e.reason ?? e.reference ?? ""} · {formatDateTime(e.createdAt)}
                  </span>
                </span>
                <span className="tabular-nums">
                  {e.amount > 0 ? "+" : ""}
                  {formatMoney(e.amount)}
                  <span className="ml-2 text-xs text-muted-foreground">
                    còn {formatMoney(e.balanceAfter)}
                  </span>
                </span>
              </li>
            ))}
            {data?.entries.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">Chưa có biến động nào.</li>
            )}
          </ul>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="h-11 rounded-full">
                Đóng
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
