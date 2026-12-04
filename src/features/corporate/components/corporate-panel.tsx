"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/features/admin/components/form-fields";
import {
  addCorporateEmployee,
  closeCorporateCycle,
  removeCorporateEmployee,
} from "@/features/corporate/actions";
import type { CorporateEmployee } from "@/types/corporate";

/** Nhân viên của công ty (khách đã có tài khoản, thêm theo số điện thoại) */
export function EmployeeManager({
  accountId,
  employees,
}: {
  accountId: number;
  employees: CorporateEmployee[];
}) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const add = async () => {
    setBusy(true);
    setError("");
    const result = await addCorporateEmployee(accountId, phone).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không thêm được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setPhone("");
  };

  const remove = async (employeeId: number) => {
    setBusy(true);
    setError("");
    const result = await removeCorporateEmployee(accountId, employeeId).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không bỏ được. Vui lòng thử lại.");
    if (!result.ok) setError(result.message);
  };

  return (
    <section aria-label="Nhân viên" className="rounded-3xl bg-background p-5 md:p-8">
      <h2 className="text-lg font-semibold">Nhân viên</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Chỉ nhân viên trong danh sách mới đặt sân bằng hạn mức của công ty. Khách cần có tài khoản
        trên hệ thống.
      </p>
      <form
        className="mb-4 flex flex-wrap items-start gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <TextField
          label="Số điện thoại nhân viên"
          type="tel"
          inputMode="tel"
          className="w-full md:w-72"
          value={phone}
          onChange={setPhone}
          maxLength={20}
        />
        <Button
          type="submit"
          disabled={busy || phone.trim() === ""}
          className="h-14 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Thêm nhân viên
        </Button>
      </form>
      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {employees.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có nhân viên nào.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {employees.map((employee) => (
            <li key={employee.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {employee.fullName ?? "Khách chưa đặt tên"}
                </span>
                <span className="block text-xs text-muted-foreground">{employee.phone ?? "-"}</span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                disabled={busy}
                onClick={() => void remove(employee.id)}
              >
                Bỏ khỏi danh sách
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Nút chốt kỳ: về 0 giờ đã dùng và sang kỳ mới, cần bấm xác nhận lần hai */
export function CloseCycleButton({ accountId }: { accountId: number }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = async () => {
    setBusy(true);
    setError("");
    const result = await closeCorporateCycle(accountId).catch(() => null);
    setBusy(false);
    setConfirm(false);
    if (!result) return setError("Không chốt được kỳ. Vui lòng thử lại.");
    if (!result.ok) setError(result.message);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant={confirm ? "destructive" : "outline"}
        className="h-11 rounded-full px-5"
        disabled={busy}
        onClick={() => (confirm ? void close() : setConfirm(true))}
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        {confirm ? "Xác nhận chốt kỳ" : "Chốt kỳ"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
