"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import {
  removeStockCheck,
  removeStockIn,
  removeStockOut,
  saveStockCheck,
  saveStockIn,
  saveStockOut,
  type WarehouseResult,
} from "@/features/warehouse/actions";
import { formatQty, parseMoney, parseQty } from "@/features/warehouse/format";
import {
  STOCK_OUT_REASONS,
  type StockCheck,
  type StockIn,
  type StockOut,
  type WarehouseOptions,
} from "@/types/warehouse";

export type DocumentKind = "in" | "out" | "check";

export type StockItemOption = {
  id: number;
  name: string;
  unitName: string | null;
  quantity: number;
};

type Line = {
  key: number;
  itemId: string;
  quantity: string;
  unitPrice: string;
  reason: string;
  note: string;
};

const LISTS: Record<DocumentKind, string> = {
  in: routes.adminWarehouseStockIns,
  out: routes.adminWarehouseStockOuts,
  check: routes.adminWarehouseStockChecks,
};

const NOUN: Record<DocumentKind, string> = {
  in: "phiếu nhập",
  out: "phiếu xuất",
  check: "phiếu kiểm kê",
};

let nextKey = 1;
const blank = (): Line => ({
  key: nextKey++,
  itemId: "",
  quantity: "",
  unitPrice: "",
  reason: "",
  note: "",
});

type Existing = StockIn | StockOut | StockCheck;

/** Dựng các dòng ban đầu: phiếu đã có thì lấy dòng của phiếu; kiểm kê thì liệt kê đủ mọi vật tư đang dùng */
function initialLines(kind: DocumentKind, doc: Existing | null, items: StockItemOption[]): Line[] {
  const lines: Line[] = [];
  if (doc) {
    for (const line of doc.items) {
      const base = { ...blank(), itemId: String(line.itemId), note: line.note ?? "" };
      if ("actualQuantity" in line) lines.push({ ...base, quantity: String(line.actualQuantity) });
      else if ("unitPrice" in line) {
        lines.push({ ...base, quantity: String(line.quantity), unitPrice: String(line.unitPrice) });
      } else lines.push({ ...base, quantity: String(line.quantity), reason: line.reason ?? "" });
    }
  }
  if (kind === "check") {
    const have = new Set(lines.map((line) => line.itemId));
    for (const item of items) {
      if (!have.has(String(item.id))) {
        lines.push({ ...blank(), itemId: String(item.id), quantity: String(item.quantity) });
      }
    }
  }
  return lines.length > 0 ? lines : [blank()];
}

/**
 * Form lập và sửa phiếu nhập, xuất, kiểm kê kho (như các form của module Warehouse ở 365sport). Ngày lập phiếu là lúc
 * lưu. Phiếu xuất không cho xuất quá tồn; phiếu kiểm kê liệt kê đủ vật tư và chỉnh tồn về số đếm thực tế.
 */
export function DocumentForm({
  kind,
  doc,
  items,
  options,
}: {
  kind: DocumentKind;
  doc: Existing | null;
  items: StockItemOption[];
  options: WarehouseOptions;
}) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>(() => initialLines(kind, doc, items));
  const [branchId, setBranchId] = useState(doc?.branchId ? String(doc.branchId) : "");
  const [employeeId, setEmployeeId] = useState(
    doc && "employeeId" in doc && doc.employeeId ? String(doc.employeeId) : "",
  );
  const [issuedTo, setIssuedTo] = useState(doc && "issuedTo" in doc ? (doc.issuedTo ?? "") : "");
  const [note, setNote] = useState(doc?.note ?? "");
  // Ngày kiểm kê (giờ trên máy), chỉ phiếu kiểm kê cho chọn; để trống là lúc lưu
  const [checkedAt, setCheckedAt] = useState(() => {
    if (!doc || !("checkedAt" in doc)) return "";
    const at = new Date(doc.checkedAt);
    return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const byId = new Map(items.map((item) => [String(item.id), item]));
  const patch = (key: number, change: Partial<Line>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
  const itemOptions = items.map((item) => ({ value: String(item.id), label: item.name }));

  const submit = async () => {
    const chosen = lines.filter((line) => line.itemId !== "");
    if (chosen.length === 0) return setError("Thêm ít nhất một vật tư.");
    if (new Set(chosen.map((line) => line.itemId)).size !== chosen.length) {
      return setError("Mỗi vật tư chỉ xuất hiện một dòng trong phiếu.");
    }
    const quantities = chosen.map((line) => parseQty(line.quantity));
    if (quantities.some((value) => value === null || Number.isNaN(value))) {
      return setError("Số lượng ở mọi dòng là số không âm.");
    }
    if (kind !== "check" && quantities.some((value) => value === 0)) {
      return setError("Số lượng phải lớn hơn 0.");
    }
    const prices = chosen.map((line) => parseMoney(line.unitPrice) ?? 0);
    if (prices.some(Number.isNaN)) return setError("Đơn giá là số nguyên không âm.");
    if (kind === "out") {
      for (const [index, line] of chosen.entries()) {
        const item = byId.get(line.itemId);
        const available = (item?.quantity ?? 0) + (doc ? stockOf(doc, line.itemId) : 0);
        if (item && (quantities[index] ?? 0) > available) {
          return setError(`${item.name} chỉ còn ${formatQty(available)}, không xuất được quá tồn.`);
        }
      }
    }
    setSaving(true);
    setError("");
    const header = { branchId: branchId ? Number(branchId) : null, note: note.trim() || null };
    const lineNote = (line: Line) => line.note.trim() || null;
    let result: WarehouseResult<unknown> | null;
    const id = doc?.id ?? null;
    if (kind === "in") {
      result = await saveStockIn(id, {
        ...header,
        items: chosen.map((line, index) => ({
          itemId: Number(line.itemId),
          quantity: quantities[index],
          unitPrice: prices[index],
          note: lineNote(line),
        })),
      }).catch(() => null);
    } else if (kind === "out") {
      result = await saveStockOut(id, {
        ...header,
        employeeId: employeeId ? Number(employeeId) : null,
        issuedTo: issuedTo.trim() || null,
        items: chosen.map((line, index) => ({
          itemId: Number(line.itemId),
          reason: line.reason || null,
          quantity: quantities[index],
          note: lineNote(line),
        })),
      }).catch(() => null);
    } else {
      result = await saveStockCheck(id, {
        ...header,
        checkedAt: checkedAt ? new Date(checkedAt).toISOString() : null,
        items: chosen.map((line, index) => ({
          itemId: Number(line.itemId),
          actualQuantity: quantities[index],
          note: lineNote(line),
        })),
      }).catch(() => null);
    }
    setSaving(false);
    if (!result) return setError("Không lưu được phiếu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(LISTS[kind]);
  };

  const remove = async () => {
    if (!doc) return;
    setSaving(true);
    const call = kind === "in" ? removeStockIn : kind === "out" ? removeStockOut : removeStockCheck;
    const result = await call(doc.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(LISTS[kind]);
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Thông tin phiếu">
          <SelectField
            label="Chi nhánh"
            value={branchId}
            onChange={setBranchId}
            options={options.branches.map((branch) => ({
              value: String(branch.id),
              label: branch.name,
            }))}
            clearLabel="Không gắn chi nhánh"
          />
          {kind === "out" && (
            <>
              <SelectField
                label="Nhân viên nhận"
                value={employeeId}
                onChange={setEmployeeId}
                options={options.employees.map((employee) => ({
                  value: String(employee.id),
                  label: employee.name,
                }))}
                clearLabel="Không chọn nhân viên"
              />
              <TextField
                label="Người nhận khác"
                value={issuedTo}
                onChange={setIssuedTo}
                maxLength={255}
                hint="Dùng khi người nhận không phải nhân viên trong danh sách."
              />
            </>
          )}
          {kind === "check" && (
            <TextField
              label="Ngày giờ kiểm kê"
              type="datetime-local"
              value={checkedAt}
              onChange={setCheckedAt}
              hint="Để trống là lúc lưu phiếu. Không chọn ngày ở tương lai."
            />
          )}
          <TextAreaField label="Ghi chú" value={note} onChange={setNote} rows={3} />
        </FormSection>

        <FormSection
          title="Vật tư"
          description={
            kind === "check"
              ? "Nhập số đếm thực tế của từng vật tư. Tồn kho sẽ được chỉnh về đúng số này."
              : undefined
          }
        >
          <div className="flex flex-col gap-4">
            {lines.map((line) => {
              const item = byId.get(line.itemId);
              return (
                <div
                  key={line.key}
                  className="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl border p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
                >
                  <SelectField
                    label="Vật tư"
                    value={line.itemId}
                    onChange={(value) => patch(line.key, { itemId: value })}
                    options={itemOptions}
                    placeholder="Chọn vật tư"
                    hint={
                      item
                        ? `Tồn hiện tại ${formatQty(item.quantity)}${item.unitName ? ` ${item.unitName}` : ""}`
                        : undefined
                    }
                  />
                  <TextField
                    label={kind === "check" ? "Số đếm thực tế" : "Số lượng"}
                    inputMode="decimal"
                    value={line.quantity}
                    onChange={(value) => patch(line.key, { quantity: value })}
                    suffix={item?.unitName ?? undefined}
                  />
                  {kind === "in" && (
                    <TextField
                      label="Đơn giá nhập"
                      inputMode="numeric"
                      suffix="đ"
                      value={line.unitPrice}
                      onChange={(value) => patch(line.key, { unitPrice: value })}
                    />
                  )}
                  {kind === "out" && (
                    <SelectField
                      label="Lý do xuất"
                      value={line.reason}
                      onChange={(value) => patch(line.key, { reason: value })}
                      options={Object.entries(STOCK_OUT_REASONS).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                      placeholder="Chọn lý do"
                      clearLabel="Không ghi lý do"
                    />
                  )}
                  {kind === "check" && (
                    <TextField
                      label="Ghi chú"
                      value={line.note}
                      onChange={(value) => patch(line.key, { note: value })}
                      maxLength={255}
                    />
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Xoá dòng"
                    className="h-12 rounded-xl"
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines((current) => current.filter((row) => row.key !== line.key))
                    }
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              className="h-11 self-start rounded-full"
              onClick={() => setLines((current) => [...current, blank()])}
            >
              <Plus aria-hidden />
              Thêm vật tư
            </Button>
          </div>
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {doc &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-full px-6"
              disabled={saving}
              onClick={() => void remove()}
            >
              Xác nhận xoá, hoàn tác tồn kho
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              onClick={() => setConfirmDelete(true)}
            >
              Xoá {NOUN[kind]}
            </Button>
          ))}
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => router.push(LISTS[kind])}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {doc ? "Lưu thay đổi" : `Lập ${NOUN[kind]}`}
        </Button>
      </div>
    </form>
  );
}

/** Số lượng vật tư đã xuất trong phiếu xuất đang sửa: sửa phiếu thì phần này được trả lại kho trước */
function stockOf(doc: Existing, itemId: string): number {
  if (!("issuedTo" in doc)) return 0;
  return doc.items
    .filter((line) => String(line.itemId) === itemId)
    .reduce((sum, line) => sum + line.quantity, 0);
}
