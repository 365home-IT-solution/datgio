"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { listHrBranches } from "@/app/admin/actions";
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
import { formatMoney } from "@/features/admin/format";
import type { HrCatalogItem, HrEmployee, HrSalaryTemplate } from "@/types/admin";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { toNumber, useHrCall } from "./hr-ui";

export type HrOptions = {
  partners: { id: string; name: string }[];
  departments: HrCatalogItem[];
  positions: HrCatalogItem[];
  salaryTypes: HrCatalogItem[];
  allowanceTypes: HrCatalogItem[];
  deductionTypes: HrCatalogItem[];
  templates: HrSalaryTemplate[];
};

const GENDERS = [
  { value: "male", label: "Nam" },
  { value: "female", label: "Nữ" },
  { value: "other", label: "Khác" },
];

type Form = {
  partnerId: string;
  name: string;
  phone: string;
  email: string;
  employeeCode: string;
  attendanceCode: string;
  idNumber: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  hireDate: string;
  departmentId: string;
  positionId: string;
  payBranchId: string;
  worksAllBranches: boolean;
  branchIds: number[];
  salaryTypeId: string;
  salaryTemplateId: string;
  baseAmount: string;
  allowances: Record<number, string>;
  deductions: Record<number, string>;
  note: string;
  isActive: boolean;
};

const toRecord = (rows: { typeId: number; amount: number | null }[]) =>
  Object.fromEntries(rows.map((row) => [row.typeId, String(row.amount ?? "")]));

const blank = (partnerId: string): Form => ({
  partnerId,
  name: "",
  phone: "",
  email: "",
  employeeCode: "",
  attendanceCode: "",
  idNumber: "",
  dateOfBirth: "",
  gender: "",
  address: "",
  hireDate: "",
  departmentId: "",
  positionId: "",
  payBranchId: "",
  worksAllBranches: false,
  branchIds: [],
  salaryTypeId: "",
  salaryTemplateId: "",
  baseAmount: "",
  allowances: {},
  deductions: {},
  note: "",
  isActive: true,
});

const fromEmployee = (e: HrEmployee): Form => ({
  partnerId: e.partnerId ?? "",
  name: e.name,
  phone: e.phone ?? "",
  email: e.email ?? "",
  employeeCode: e.employeeCode ?? "",
  attendanceCode: e.attendanceCode ?? "",
  idNumber: e.idNumber ?? "",
  dateOfBirth: e.dateOfBirth ?? "",
  gender: e.gender ?? "",
  address: e.address ?? "",
  hireDate: e.hireDate ?? "",
  departmentId: e.departmentId ? String(e.departmentId) : "",
  positionId: e.positionId ? String(e.positionId) : "",
  payBranchId: e.payBranchId ? String(e.payBranchId) : "",
  worksAllBranches: e.worksAllBranches,
  branchIds: e.branchIds,
  salaryTypeId: e.salaryTypeId ? String(e.salaryTypeId) : "",
  salaryTemplateId: e.salaryTemplateId ? String(e.salaryTemplateId) : "",
  baseAmount: e.baseAmount === null ? "" : String(e.baseAmount),
  allowances: toRecord(e.allowances),
  deductions: toRecord(e.deductions),
  note: e.note ?? "",
  isActive: e.isActive,
});

/** Thêm hoặc sửa nhân viên: hồ sơ, vị trí, nơi làm việc, lương cơ bản, phụ cấp và khấu trừ (chọn mẫu lương để điền sẵn) */
export function HrEmployeeDialog({
  employee,
  options,
  defaultPartnerId,
}: {
  employee: HrEmployee | null;
  options: HrOptions;
  defaultPartnerId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(() =>
    employee ? fromEmployee(employee) : blank(defaultPartnerId),
  );
  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const { busy, error, setError, call } = useHrCall(() => router.refresh());
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const loadBranches = async (partnerId: string) => {
    if (!partnerId) return setBranches([]);
    const result = await listHrBranches(partnerId).catch(() => null);
    setBranches(result?.ok ? result.data : []);
  };

  const visible = (items: HrCatalogItem[]) =>
    items.filter((item) => item.isActive && (!item.partnerId || item.partnerId === form.partnerId));
  const templates = options.templates.filter(
    (item) => item.isActive && (!item.partnerId || item.partnerId === form.partnerId),
  );

  const applyTemplate = (id: string) => {
    const template = options.templates.find((item) => String(item.id) === id);
    setForm((f) => ({
      ...f,
      salaryTemplateId: id,
      ...(template && {
        salaryTypeId: String(template.salaryTypeId),
        baseAmount: String(template.baseAmount),
        allowances: toRecord(template.allowances),
        deductions: toRecord(template.deductions),
      }),
    }));
  };

  const toggleLine = (key: "allowances" | "deductions", id: number, on: boolean) =>
    setForm((f) => {
      const next = { ...f[key] };
      if (on) next[id] = "";
      else delete next[id];
      return { ...f, [key]: next };
    });

  const lines = (key: "allowances" | "deductions") =>
    Object.entries(form[key]).map(([id, amount]) => ({
      typeId: Number(id),
      amount: amount === "" ? null : toNumber(amount),
    }));

  const submit = async () => {
    const ok = await call({
      op: "employeeSave",
      id: employee?.id ?? null,
      body: {
        partnerId: form.partnerId,
        name: form.name,
        phone: form.phone,
        email: form.email,
        employeeCode: form.employeeCode,
        attendanceCode: form.attendanceCode,
        idNumber: form.idNumber,
        dateOfBirth: form.dateOfBirth,
        gender: form.gender || null,
        address: form.address,
        facebookUrl: null,
        hireDate: form.hireDate,
        note: form.note,
        departmentId: toNumber(form.departmentId),
        positionId: toNumber(form.positionId),
        payBranchId: toNumber(form.payBranchId),
        worksAllBranches: form.worksAllBranches,
        branchIds: form.branchIds,
        salaryTypeId: toNumber(form.salaryTypeId),
        salaryTemplateId: toNumber(form.salaryTemplateId),
        baseAmount: toNumber(form.baseAmount),
        allowances: lines("allowances"),
        deductions: lines("deductions"),
        isActive: form.isActive,
      },
    });
    if (ok) {
      setOpen(false);
      if (!employee) setForm(blank(defaultPartnerId));
    }
  };

  const typeRows = (key: "allowances" | "deductions", items: HrCatalogItem[], title: string) => (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold">{title}</h4>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Chưa có loại nào.</p>}
      {items.map((item) => {
        const checked = String(item.id) in form[key];
        return (
          <div key={item.id} className="flex flex-wrap items-center gap-3">
            <label className="flex min-w-48 flex-1 items-center gap-2 text-sm">
              <Checkbox
                checked={checked}
                onCheckedChange={(value) => toggleLine(key, item.id, value === true)}
              />
              {item.name}
              <span className="text-xs text-muted-foreground">
                {item.calcType === "percentage"
                  ? `${item.defaultAmount}% lương cơ bản`
                  : formatMoney(item.defaultAmount ?? 0)}
              </span>
            </label>
            {checked && (
              <TextField
                label="Số tiền (trống = mặc định)"
                inputMode="numeric"
                className="w-56"
                value={form[key][item.id] ?? ""}
                onChange={(value) =>
                  setForm((f) => ({ ...f, [key]: { ...f[key], [item.id]: value } }))
                }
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
        className={employee ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        aria-label={employee ? `Sửa ${employee.name}` : "Thêm nhân viên"}
        onClick={() => {
          setOpen(true);
          setError("");
          void loadBranches(form.partnerId);
        }}
      >
        {employee ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {employee ? "Sửa" : "Thêm nhân viên"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>{employee ? "Sửa nhân viên" : "Thêm nhân viên"}</DialogTitle>
            <DialogDescription>
              Khoản phụ cấp, khấu trừ tính theo phần trăm được quy ra tiền lúc lưu.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Đối tác"
                value={form.partnerId}
                options={options.partners.map((p) => ({ value: p.id, label: p.name }))}
                onChange={(value) => {
                  setForm((f) => ({ ...f, partnerId: value, payBranchId: "", branchIds: [] }));
                  void loadBranches(value);
                }}
              />
              <TextField label="Họ tên" value={form.name} onChange={(v) => set("name", v)} />
              <TextField
                label="Số điện thoại"
                inputMode="tel"
                value={form.phone}
                onChange={(v) => set("phone", v)}
              />
              <TextField
                label="Email"
                type="email"
                value={form.email}
                onChange={(v) => set("email", v)}
              />
              <TextField
                label="Mã nhân viên (trống = tự sinh)"
                value={form.employeeCode}
                onChange={(v) => set("employeeCode", v)}
              />
              <TextField
                label="Mã chấm công"
                value={form.attendanceCode}
                onChange={(v) => set("attendanceCode", v)}
              />
              <TextField
                label="Số CCCD"
                value={form.idNumber}
                onChange={(v) => set("idNumber", v)}
              />
              <TextField
                label="Ngày sinh (YYYY-MM-DD)"
                value={form.dateOfBirth}
                onChange={(v) => set("dateOfBirth", v)}
              />
              <SelectField
                label="Giới tính"
                value={form.gender}
                options={GENDERS}
                clearLabel="Bỏ chọn"
                onChange={(v) => set("gender", v)}
              />
              <TextField
                label="Ngày vào làm (YYYY-MM-DD)"
                value={form.hireDate}
                onChange={(v) => set("hireDate", v)}
              />
              <TextField
                label="Địa chỉ"
                value={form.address}
                onChange={(v) => set("address", v)}
                className="sm:col-span-2"
              />
              <SelectField
                label="Phòng ban"
                value={form.departmentId}
                clearLabel="Bỏ chọn"
                options={options.departments
                  .filter((d) => d.isActive)
                  .map((d) => ({ value: String(d.id), label: d.name }))}
                onChange={(v) => set("departmentId", v)}
              />
              <SelectField
                label="Chức vụ"
                value={form.positionId}
                clearLabel="Bỏ chọn"
                options={options.positions
                  .filter((d) => d.isActive)
                  .map((d) => ({ value: String(d.id), label: d.name }))}
                onChange={(v) => set("positionId", v)}
              />
            </div>

            <h3 className="text-sm font-semibold">Nơi làm việc</h3>
            <SwitchRow
              label="Làm ở mọi chi nhánh"
              checked={form.worksAllBranches}
              onCheckedChange={(v) => set("worksAllBranches", v)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Chi nhánh tính lương"
                value={form.payBranchId}
                clearLabel="Bỏ chọn"
                options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
                onChange={(v) => set("payBranchId", v)}
              />
            </div>
            {!form.worksAllBranches && branches.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {branches.map((b) => (
                  <label key={b.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.branchIds.includes(b.id)}
                      onCheckedChange={(value) =>
                        set(
                          "branchIds",
                          value === true
                            ? [...form.branchIds, b.id]
                            : form.branchIds.filter((id) => id !== b.id),
                        )
                      }
                    />
                    {b.name}
                  </label>
                ))}
              </div>
            )}

            <h3 className="text-sm font-semibold">Lương</h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                label="Mẫu lương (điền sẵn)"
                value={form.salaryTemplateId}
                clearLabel="Bỏ chọn"
                options={templates.map((t) => ({ value: String(t.id), label: t.name }))}
                onChange={applyTemplate}
              />
              <SelectField
                label="Loại lương"
                value={form.salaryTypeId}
                clearLabel="Bỏ chọn"
                options={visible(options.salaryTypes).map((t) => ({
                  value: String(t.id),
                  label: `${t.name}${t.calcType === "piece_rate" ? " (theo lượt)" : ""}`,
                }))}
                onChange={(v) => set("salaryTypeId", v)}
              />
              <TextField
                label="Lương cơ bản (đ)"
                inputMode="numeric"
                value={form.baseAmount}
                onChange={(v) => set("baseAmount", v)}
              />
            </div>
            {typeRows("allowances", visible(options.allowanceTypes), "Phụ cấp")}
            {typeRows("deductions", visible(options.deductionTypes), "Khấu trừ")}

            <TextAreaField label="Ghi chú" value={form.note} onChange={(v) => set("note", v)} />
            <SwitchRow
              label="Đang làm việc"
              description="Tắt khi nghỉ việc: nhân viên không còn trong bảng lương mới, lịch sử vẫn giữ."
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
