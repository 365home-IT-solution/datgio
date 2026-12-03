"use client";

import { Calculator, LoaderCircle, Percent } from "lucide-react";
import { useState } from "react";
import {
  adjustSettlement,
  generateSettlements,
  paySettlement,
  setPartnerCommissionRate,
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import type { CourtSettlement, PartnerCommissionRate } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

/** Chạy một thao tác, giữ trạng thái đang xử lý và thông báo lỗi tiếng Việt */
function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<{ ok: true } | { ok: false; message: string }>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    return true;
  };
  return { pending, error, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** Lập đối soát tháng đã kết thúc: một đối tác, hoặc mọi đối tác đã duyệt (như `Lập đối soát tháng` của 365sport) */
export function GenerateSettlementsButton({
  months,
  partners,
}: {
  months: { value: string; label: string }[];
  partners: PartnerCommissionRate[];
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(months[0]?.value ?? "");
  const [partnerId, setPartnerId] = useState("");
  const [note, setNote] = useState("");
  const { pending, error, run } = useAction();

  const submit = async () => {
    setNote("");
    let message = "";
    const done = await run(async () => {
      const result = await generateSettlements(month, partnerId || null);
      if (result.ok) {
        message = `Đã lập ${result.data.created} bảng đối soát.${
          result.data.skipped.length > 0
            ? ` Bỏ qua ${result.data.skipped.length}: ${result.data.skipped
                .map((item) => `${item.name} (${item.reason})`)
                .join("; ")}`
            : ""
        }`;
      }
      return result;
    });
    if (done) setNote(message);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setNote("");
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          className="h-10 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
        >
          <Calculator aria-hidden />
          Lập đối soát tháng
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} sm:max-w-md`}>
        <DialogHeader>
          <DialogTitle>Lập đối soát tháng</DialogTitle>
          <DialogDescription>
            Doanh thu ròng của tháng (thực thu trừ hoàn tiền) nhân tỉ lệ hoa hồng trong hợp đồng.
            Lập lại sẽ tính lại các bảng còn chờ thu, bảng đã thu thì giữ nguyên.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SelectField label="Tháng" value={month} onChange={setMonth} options={months} />
          <SelectField
            label="Đối tác"
            value={partnerId}
            onChange={setPartnerId}
            clearLabel="Tất cả đối tác đã duyệt"
            options={partners.map((item) => ({ value: item.id, label: item.name }))}
          />
          <Alert>{error}</Alert>
          {note && (
            <p role="status" className="text-sm text-muted-foreground">
              {note}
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
              disabled={pending || !month}
              className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              Lập đối soát
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Đặt tỉ lệ hoa hồng trong hợp đồng của từng đối tác (chuỗi tự do như bản cũ: 10 hoặc 10%) */
export function CommissionRatesButton({ partners }: { partners: PartnerCommissionRate[] }) {
  const [open, setOpen] = useState(false);
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? "");
  const [rates, setRates] = useState(() => new Map(partners.map((item) => [item.id, item.rate])));
  const [saved, setSaved] = useState("");
  const { pending, error, run } = useAction();
  const rate = rates.get(partnerId) ?? "";

  const submit = async () => {
    setSaved("");
    const done = await run(() => setPartnerCommissionRate(partnerId, rate));
    if (done) setSaved("Đã lưu tỉ lệ.");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSaved("");
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-4">
          <Percent aria-hidden />
          Tỉ lệ hoa hồng
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} sm:max-w-md`}>
        <DialogHeader>
          <DialogTitle>Tỉ lệ hoa hồng của đối tác</DialogTitle>
          <DialogDescription>
            Tỉ lệ trong hợp đồng, ví dụ 10 hoặc 10%. Để trống là 0%. Chỉ ảnh hưởng các bảng lập sau.
          </DialogDescription>
        </DialogHeader>
        {partners.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có đối tác nào đã duyệt.</p>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <SelectField
              label="Đối tác"
              value={partnerId}
              onChange={(next) => {
                setPartnerId(next);
                setSaved("");
              }}
              options={partners.map((item) => ({ value: item.id, label: item.name }))}
            />
            <TextField
              label="Tỉ lệ hoa hồng (%)"
              value={rate}
              maxLength={6}
              onChange={(next) => {
                setRates((current) => new Map(current).set(partnerId, next));
                setSaved("");
              }}
            />
            <Alert>{error}</Alert>
            {saved && (
              <p role="status" className="text-sm text-muted-foreground">
                {saved}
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
                Lưu
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Thao tác trên một bảng chờ thu: điều chỉnh tay (+/-) và ghi nhận đã thu. Bảng đã thu không còn thao tác. */
export function SettlementActions({ settlement }: { settlement: CourtSettlement }) {
  const [dialog, setDialog] = useState<"adjust" | "pay" | null>(null);
  const [amount, setAmount] = useState(String(settlement.adjustmentAmount));
  const [note, setNote] = useState(settlement.adjustmentNote ?? "");
  const [method, setMethod] = useState("transfer");
  const [reference, setReference] = useState("");
  const { pending, error, run } = useAction();

  if (settlement.status === "paid") return null;

  const submit = async () => {
    const done = await run(() =>
      dialog === "adjust"
        ? adjustSettlement(settlement.id, Number(amount) || 0, note)
        : paySettlement(settlement.id, method, reference),
    );
    if (done) setDialog(null);
  };

  return (
    <span className="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => setDialog("adjust")}
      >
        Điều chỉnh
      </Button>
      <Button
        type="button"
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => setDialog("pay")}
      >
        Đã thu
      </Button>
      <Dialog open={dialog !== null} onOpenChange={(next) => !next && setDialog(null)}>
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          <DialogHeader>
            <DialogTitle>
              {dialog === "adjust" ? "Điều chỉnh hoa hồng" : "Ghi nhận đã thu hoa hồng"}
            </DialogTitle>
            <DialogDescription>
              {settlement.partnerName} · tháng {settlement.month} · hoa hồng{" "}
              {money(settlement.commissionAmount)}
              {dialog === "pay" ? `, phải thu ${money(settlement.amountDue)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {dialog === "adjust" ? (
              <>
                <TextField
                  label="Số tiền điều chỉnh (+ tăng, − giảm)"
                  inputMode="numeric"
                  value={amount}
                  onChange={(next) => setAmount(next.replace(/(?!^-)[^\d]/g, ""))}
                />
                <TextField label="Lý do" value={note} onChange={setNote} maxLength={500} />
              </>
            ) : (
              <>
                <SelectField
                  label="Hình thức"
                  value={method}
                  onChange={setMethod}
                  options={[
                    { value: "transfer", label: "Chuyển khoản" },
                    { value: "cash", label: "Tiền mặt" },
                  ]}
                />
                <TextField
                  label="Mã giao dịch / ghi chú"
                  value={reference}
                  onChange={setReference}
                  maxLength={100}
                />
              </>
            )}
            <Alert>{error}</Alert>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-full"
                onClick={() => setDialog(null)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {pending && <LoaderCircle aria-hidden className="animate-spin" />}
                {dialog === "adjust" ? "Lưu điều chỉnh" : "Xác nhận đã thu"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </span>
  );
}
