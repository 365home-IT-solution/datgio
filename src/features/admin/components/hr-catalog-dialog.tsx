"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import type { HrCatalogItem, HrCatalogKind, HrSalaryTemplate, HrTemplateLine } from "@/types/admin";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { toNumber, useHrCall } from "./hr-ui";

type Partner = { id: string; name: string };

export const KIND_LABEL: Record<HrCatalogKind, string> = {
  departments: "Phòng ban",
  positions: "Chức vụ",
  "salary-types": "Loại lương",
  "allowance-types": "Loại phụ cấp",
  "deduction-types": "Loại khấu trừ",
};

const SCOPED = (kind: HrCatalogKind) => kind !== "departments" && kind !== "positions";

/** Thêm hoặc sửa một mục danh mục; loại lương có thêm đơn giá theo lượt, phụ cấp và khấu trừ có cách tính */
export function HrCatalogDialog({
  kind,
  item,
  partners,
}: {
  kind: HrCatalogKind;
  item: HrCatalogItem | null;
  partners: Partner[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: item?.name ?? "",
    description: item?.description ?? "",
    isActive: item?.isActive ?? true,
    partnerId: item?.partnerId ?? "",
    calcType: item?.calcType ?? "fixed",
    defaultAmount:
      item?.defaultAmount === null || item?.defaultAmount === undefined
        ? ""
        : String(item.defaultAmount),
    roomCleaningRate: item?.roomCleaningRate == null ? "" : String(item.roomCleaningRate),
    consultationRate: item?.consultationRate == null ? "" : String(item.consultationRate),
  });
  const { busy, error, setError, call } = useHrCall(() => router.refresh());
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    const body: Record<string, unknown> = {
      name: form.name,
      description: form.description,
      isActive: form.isActive,
    };
    if (SCOPED(kind)) {
      body.partnerId = form.partnerId || null;
      body.calcType = form.calcType;
    }
    if (kind === "salary-types") {
      body.roomCleaningRate = toNumber(form.roomCleaningRate);
      body.consultationRate = toNumber(form.consultationRate);
    }
    if (kind === "allowance-types" || kind === "deduction-types") {
      body.defaultAmount = toNumber(form.defaultAmount) ?? 0;
    }
    if (await call({ op: "catalogSave", kind, id: item?.id ?? null, body })) setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={item ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        aria-label={item ? `Sửa ${item.name}` : `Thêm ${KIND_LABEL[kind].toLowerCase()}`}
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        {item ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {item ? "Sửa" : `Thêm ${KIND_LABEL[kind].toLowerCase()}`}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-lg`}
        >
          <DialogHeader>
            <DialogTitle>
              {item ? "Sửa" : "Thêm"} {KIND_LABEL[kind].toLowerCase()}
            </DialogTitle>
            <DialogDescription>
              {SCOPED(kind)
                ? "Để trống đối tác thì mục này dùng chung cho mọi đối tác."
                : "Dùng chung cho mọi đối tác."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextField label="Tên" value={form.name} onChange={(v) => set("name", v)} />
            {SCOPED(kind) && (
              <SelectField
                label="Đối tác"
                value={form.partnerId}
                clearLabel="Dùng chung"
                placeholder="Dùng chung"
                options={partners.map((p) => ({ value: p.id, label: p.name }))}
                onChange={(v) => set("partnerId", v)}
              />
            )}
            {kind === "salary-types" && (
              <>
                <SelectField
                  label="Cách tính lương"
                  value={form.calcType}
                  options={[
                    { value: "fixed", label: "Lương cố định" },
                    { value: "piece_rate", label: "Theo lượt công việc (vd lễ tân)" },
                  ]}
                  onChange={(v) => set("calcType", v)}
                />
                {form.calcType === "piece_rate" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      label="Đơn giá mỗi lượt dọn sân (đ)"
                      inputMode="numeric"
                      value={form.roomCleaningRate}
                      onChange={(v) => set("roomCleaningRate", v)}
                    />
                    <TextField
                      label="Đơn giá mỗi lượt tư vấn (đ)"
                      inputMode="numeric"
                      value={form.consultationRate}
                      onChange={(v) => set("consultationRate", v)}
                    />
                  </div>
                )}
              </>
            )}
            {(kind === "allowance-types" || kind === "deduction-types") && (
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label="Cách tính"
                  value={form.calcType}
                  options={[
                    { value: "fixed", label: "Số tiền cố định" },
                    { value: "percentage", label: "Phần trăm lương cơ bản" },
                  ]}
                  onChange={(v) => set("calcType", v)}
                />
                <TextField
                  label={form.calcType === "percentage" ? "Mặc định (%)" : "Mặc định (đ)"}
                  inputMode="numeric"
                  value={form.defaultAmount}
                  onChange={(v) => set("defaultAmount", v)}
                />
              </div>
            )}
            <TextAreaField
              label="Mô tả"
              value={form.description}
              onChange={(v) => set("description", v)}
            />
            <SwitchRow
              label="Đang dùng"
              checked={form.isActive}
              onCheckedChange={(v) => set("isActive", v)}
            />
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
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Xoá mục chưa dùng (backend chặn khi đang được nhân viên hoặc mẫu lương sử dụng) */
export function HrDeleteButton({
  op,
  label,
}: {
  op: { op: "catalogDelete"; kind: string; id: number } | { op: "templateDelete"; id: number };
  label: string;
}) {
  const router = useRouter();
  const { busy, error, call } = useHrCall(() => router.refresh());
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        aria-label={`Xoá ${label}`}
        className="h-9 rounded-full px-3 text-sm"
        onClick={() => {
          if (window.confirm(`Xoá "${label}"?`)) void call(op);
        }}
      >
        <Trash2 aria-hidden />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  );
}

type TemplateOptions = {
  partners: Partner[];
  salaryTypes: HrCatalogItem[];
  allowanceTypes: HrCatalogItem[];
  deductionTypes: HrCatalogItem[];
};

/** Mẫu lương: loại lương, lương cơ bản và các khoản phụ cấp, khấu trừ đi kèm */
export function HrTemplateDialog({
  template,
  options,
}: {
  template: HrSalaryTemplate | null;
  options: TemplateOptions;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const toMap = (rows: HrTemplateLine[] | undefined) =>
    Object.fromEntries((rows ?? []).map((row) => [row.typeId, String(row.amount ?? "")]));
  const [form, setForm] = useState({
    name: template?.name ?? "",
    description: template?.description ?? "",
    isActive: template?.isActive ?? true,
    partnerId: template?.partnerId ?? "",
    salaryTypeId: template ? String(template.salaryTypeId) : "",
    baseAmount: template ? String(template.baseAmount) : "",
    allowances: toMap(template?.allowances),
    deductions: toMap(template?.deductions),
  });
  const { busy, error, setError, call } = useHrCall(() => router.refresh());

  const lines = (key: "allowances" | "deductions") =>
    Object.entries(form[key]).map(([id, amount]) => ({
      typeId: Number(id),
      amount: amount === "" ? null : toNumber(amount),
    }));

  const usable = (items: HrCatalogItem[]) =>
    items.filter(
      (i) => i.isActive && (!i.partnerId || i.partnerId === form.partnerId || !form.partnerId),
    );

  const rows = (key: "allowances" | "deductions", items: HrCatalogItem[], title: string) => (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">{title}</h4>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Chưa có loại nào.</p>}
      {items.map((item) => {
        const checked = String(item.id) in form[key];
        return (
          <div key={item.id} className="flex flex-wrap items-center gap-3">
            <label className="flex min-w-40 flex-1 items-center gap-2 text-sm">
              <Checkbox
                checked={checked}
                onCheckedChange={(value) =>
                  setForm((f) => {
                    const next = { ...f[key] };
                    if (value === true) next[item.id] = "";
                    else delete next[item.id];
                    return { ...f, [key]: next };
                  })
                }
              />
              {item.name}
            </label>
            {checked && (
              <TextField
                label="Số tiền (trống = mặc định)"
                inputMode="numeric"
                className="w-56"
                value={form[key][item.id] ?? ""}
                onChange={(v) => setForm((f) => ({ ...f, [key]: { ...f[key], [item.id]: v } }))}
              />
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={template ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        onClick={() => {
          setOpen(true);
          setError("");
        }}
      >
        {template ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {template ? "Sửa" : "Thêm mẫu lương"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}
        >
          <DialogHeader>
            <DialogTitle>{template ? "Sửa mẫu lương" : "Thêm mẫu lương"}</DialogTitle>
            <DialogDescription>
              Chọn mẫu này khi thêm nhân viên để điền sẵn lương cơ bản, phụ cấp và khấu trừ.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void call({
                op: "templateSave",
                id: template?.id ?? null,
                body: {
                  partnerId: form.partnerId || null,
                  name: form.name,
                  salaryTypeId: toNumber(form.salaryTypeId),
                  baseAmount: toNumber(form.baseAmount) ?? 0,
                  description: form.description,
                  isActive: form.isActive,
                  allowances: lines("allowances"),
                  deductions: lines("deductions"),
                },
              }).then((ok) => ok && setOpen(false));
            }}
          >
            <TextField
              label="Tên mẫu"
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            />
            <SelectField
              label="Đối tác"
              value={form.partnerId}
              clearLabel="Dùng chung"
              placeholder="Dùng chung"
              options={options.partners.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(v) => setForm((f) => ({ ...f, partnerId: v }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Loại lương"
                value={form.salaryTypeId}
                options={usable(options.salaryTypes).map((t) => ({
                  value: String(t.id),
                  label: t.name,
                }))}
                onChange={(v) => setForm((f) => ({ ...f, salaryTypeId: v }))}
              />
              <TextField
                label="Lương cơ bản (đ)"
                inputMode="numeric"
                value={form.baseAmount}
                onChange={(v) => setForm((f) => ({ ...f, baseAmount: v }))}
              />
            </div>
            {rows("allowances", usable(options.allowanceTypes), "Phụ cấp")}
            {rows("deductions", usable(options.deductionTypes), "Khấu trừ")}
            <TextAreaField
              label="Mô tả"
              value={form.description}
              onChange={(v) => setForm((f) => ({ ...f, description: v }))}
            />
            <SwitchRow
              label="Đang dùng"
              checked={form.isActive}
              onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
            />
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
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
