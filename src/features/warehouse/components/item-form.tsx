"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  FormSection,
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { removeWarehouseItem, saveWarehouseItem } from "@/features/warehouse/actions";
import { parseMoney, parseQty } from "@/features/warehouse/format";
import { routes } from "@/constants/routes";
import type { WarehouseItem, WarehouseOptions } from "@/types/warehouse";

/**
 * Form thêm và sửa vật tư (như WarehouseItemForm của 365sport). Tồn kho nên chỉ nhập khi khởi tạo; sau đó đổi qua
 * phiếu nhập, xuất, kiểm kê. Sửa tay số tồn vẫn được và được ghi vào lịch sử biến động.
 */
export function WarehouseItemForm({
  item,
  options,
}: {
  item: WarehouseItem | null;
  options: WarehouseOptions;
}) {
  const router = useRouter();
  const [name, setName] = useState(item?.name ?? "");
  const [sku, setSku] = useState(item?.sku ?? "");
  const [branchId, setBranchId] = useState(item?.branchId ? String(item.branchId) : "");
  const [categoryId, setCategoryId] = useState(item?.categoryId ? String(item.categoryId) : "");
  const [unitId, setUnitId] = useState(item?.unitId ? String(item.unitId) : "");
  const [unitPrice, setUnitPrice] = useState(item?.unitPrice != null ? String(item.unitPrice) : "");
  const [quantity, setQuantity] = useState(String(item?.quantity ?? 0));
  const [inUse, setInUse] = useState(String(item?.quantityInUse ?? 0));
  const [min, setMin] = useState(String(item?.minQuantity ?? 0));
  const [description, setDescription] = useState(item?.description ?? "");
  const [isActive, setIsActive] = useState(item?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const qty = parseQty(quantity);
    const used = parseQty(inUse);
    const minimum = parseQty(min);
    const price = parseMoney(unitPrice);
    if (name.trim() === "") return setError("Nhập tên vật tư.");
    if (!unitId) return setError("Chọn đơn vị tính.");
    if ([qty, used, minimum].some((value) => value === null || Number.isNaN(value))) {
      return setError("Tồn kho, đang sử dụng và ngưỡng tối thiểu là số không âm.");
    }
    if (Number.isNaN(price)) return setError("Đơn giá là số nguyên không âm.");
    setSaving(true);
    setError("");
    const result = await saveWarehouseItem(item?.id ?? null, {
      name: name.trim(),
      sku: sku.trim() || null,
      branchId: branchId ? Number(branchId) : null,
      categoryId: categoryId ? Number(categoryId) : null,
      unitId: Number(unitId),
      unitPrice: price,
      quantity: qty,
      quantityInUse: used,
      minQuantity: minimum,
      description: description.trim() || null,
      isActive,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được vật tư. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminWarehouseItems);
  };

  const remove = async () => {
    if (!item) return;
    setSaving(true);
    const result = await removeWarehouseItem(item.id).catch(() => null);
    setSaving(false);
    setConfirmDelete(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.adminWarehouseItems);
  };

  const toOptions = (rows: { id: number; name: string }[]) =>
    rows.map((row) => ({ value: String(row.id), label: row.name }));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Thông tin vật tư">
          <TextField
            label="Tên vật tư"
            value={name}
            onChange={setName}
            maxLength={255}
            required
            hint="Ví dụ: bóng đá, lưới, nước suối."
          />
          <TextField label="Mã vật tư (SKU)" value={sku} onChange={setSku} maxLength={100} />
          <SelectField
            label="Chi nhánh"
            value={branchId}
            onChange={setBranchId}
            options={toOptions(options.branches)}
            clearLabel="Không gắn chi nhánh"
          />
          <SelectField
            label="Nhóm"
            value={categoryId}
            onChange={setCategoryId}
            options={toOptions(options.categories)}
            clearLabel="Chưa phân nhóm"
            hint="Báo cáo tài chính cộng chi phí theo nhóm này."
          />
          <SelectField
            label="Đơn vị tính"
            value={unitId}
            onChange={setUnitId}
            options={toOptions(options.units)}
          />
          <TextField
            label="Đơn giá tham chiếu"
            inputMode="numeric"
            suffix="đ"
            value={unitPrice}
            onChange={setUnitPrice}
            hint="Chi phí vật tư trong báo cáo = số lượng xuất nhân đơn giá này."
          />
        </FormSection>

        <FormSection title="Tồn kho">
          <TextField
            label="Tồn kho hiện tại"
            inputMode="decimal"
            value={quantity}
            onChange={setQuantity}
            hint="Chỉ nên nhập khi khởi tạo. Mọi lần sửa tay đều được ghi vào lịch sử biến động."
          />
          <TextField
            label="Đang sử dụng"
            inputMode="decimal"
            value={inUse}
            onChange={setInUse}
            hint="Đã cấp phát nhưng chưa xuất hẳn. Dự phòng = tồn kho trừ đang sử dụng."
          />
          <TextField
            label="Ngưỡng tồn tối thiểu"
            inputMode="decimal"
            value={min}
            onChange={setMin}
            hint="Cảnh báo khi tồn kho chạm ngưỡng này. Để 0 là không cảnh báo."
          />
          <TextAreaField label="Ghi chú" value={description} onChange={setDescription} rows={3} />
          <SwitchRow
            label="Đang sử dụng"
            description="Vật tư tắt không hiện khi lập phiếu mới."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
        </FormSection>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        {item &&
          (confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="h-12 rounded-full px-6"
              disabled={saving}
              onClick={() => void remove()}
            >
              Xác nhận xoá vật tư
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              onClick={() => setConfirmDelete(true)}
            >
              Xoá
            </Button>
          ))}
        <Button
          type="button"
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => router.push(routes.adminWarehouseItems)}
        >
          Huỷ
        </Button>
        <Button
          type="submit"
          disabled={saving}
          className="h-12 rounded-full bg-foreground px-8 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          {item ? "Lưu thay đổi" : "Thêm vật tư"}
        </Button>
      </div>
    </form>
  );
}
