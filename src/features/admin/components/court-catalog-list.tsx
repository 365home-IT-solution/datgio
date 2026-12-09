"use client";

import { FolderOpen, LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { saveCourtAmenity, saveCourtService, saveSportCategory } from "@/app/admin/actions";
import { brandFont } from "@/config/fonts";
import { fromNumber, formatMoney, toAmount, toText } from "@/features/admin/format";
import { thumbUrl } from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { CourtAmenity, CourtService, SportCategory } from "@/types/admin";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { RoomPhotoLibrary } from "./room-photo-library";
import { RoomThumb } from "./room-thumb";

type Item = SportCategory | CourtAmenity | CourtService;
type Kind = "category" | "amenity" | "service";

const LABEL: Record<Kind, { one: string; add: string; hint: string }> = {
  category: {
    one: "danh mục",
    add: "Thêm danh mục",
    hint: "Môn thể thao hoặc loại sân, dùng để phân loại sân (bóng đá, cầu lông, tennis…).",
  },
  amenity: {
    one: "tiện ích",
    add: "Thêm tiện ích",
    hint: "Tiện ích đi kèm sân (đèn chiếu sáng, phòng thay đồ, bãi xe…).",
  },
  service: {
    one: "dịch vụ",
    add: "Thêm dịch vụ",
    hint: "Dịch vụ thu thêm ngoài tiền sân (thuê bóng, nước uống, trọng tài…).",
  },
};

const isService = (item: Item): item is CourtService => "price" in item;
const isCategory = (item: Item): item is SportCategory => "slug" in item;

/**
 * Danh sách danh mục môn thể thao, tiện ích hoặc dịch vụ của sân: mỗi dòng có tên, số sân đang dùng,
 * trạng thái; bấm "Sửa" hay "Thêm" mở hộp thoại. Không có xoá: tắt "Đang dùng" để ẩn.
 */
export function CourtCatalogList({
  kind,
  items,
  rentableItems = [],
}: {
  kind: Kind;
  items: Item[];
  /** Vật tư trong kho có thể gắn với dịch vụ thuê dụng cụ */
  rentableItems?: { id: number; name: string }[];
}) {
  const [editing, setEditing] = useState<Item | "new" | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">Chưa có {LABEL[kind].one} nào.</p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 px-5 py-3">
              {isCategory(item) && (
                <RoomThumb name={item.name} color={null} imageUrl={item.image?.url} size={44} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{item.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {item.courtCount} sân đang dùng
                  {isService(item) &&
                    ` · ${formatMoney(item.price)}${item.unit ? ` / ${item.unit}` : ""}`}
                  {isService(item) && item.warehouseItemName && ` · thuê ${item.warehouseItemName}`}
                </span>
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-medium",
                  item.isActive ? "text-primary" : "text-muted-foreground",
                )}
              >
                {item.isActive ? "Đang dùng" : "Đã tắt"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Sửa ${item.name}`}
                onClick={() => setEditing(item)}
                className="size-10 shrink-0 rounded-full"
              >
                <Pencil aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={() => setEditing("new")}
        className="h-12 self-start rounded-xl px-5 text-base"
      >
        <Plus aria-hidden />
        {LABEL[kind].add}
      </Button>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing !== null && (
          <CatalogDialog
            // Mở mục khác thì dựng lại form với giá trị của mục đó
            key={editing === "new" ? "new" : editing.id}
            kind={kind}
            item={editing === "new" ? null : editing}
            rentableItems={rentableItems}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function CatalogDialog({
  kind,
  item,
  rentableItems,
  onDone,
}: {
  kind: Kind;
  item: Item | null;
  rentableItems: { id: number; name: string }[];
  onDone: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(
    item && (isCategory(item) || isService(item)) ? (item.description ?? "") : "",
  );
  const [price, setPrice] = useState(item && isService(item) ? fromNumber(item.price) : "0");
  const [unit, setUnit] = useState(item && isService(item) ? (item.unit ?? "") : "");
  const [warehouseItemId, setWarehouseItemId] = useState(
    item && isService(item) && item.warehouseItemId ? String(item.warehouseItemId) : "",
  );
  const [sortOrder, setSortOrder] = useState(String(item?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(item?.isActive ?? true);
  const [isOutdoor, setIsOutdoor] = useState(item && isCategory(item) ? item.isOutdoor : false);
  // Ảnh tuỳ chọn của danh mục (chọn từ thư viện)
  const [image, setImage] = useState<{ id: number; url: string | null } | null>(
    item && isCategory(item) ? item.image : null,
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const label = LABEL[kind].one;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const order = toAmount(sortOrder) ?? 0;
    const money = toAmount(price) ?? 0;
    if (name.trim().length < 2) return setError(`Vui lòng nhập tên ${label}.`);
    if (!Number.isInteger(order) || order < 0) return setError("Thứ tự là số nguyên từ 0.");
    if (kind === "service" && (Number.isNaN(money) || money < 0)) {
      return setError("Giá chỉ nhập chữ số, ví dụ 20000.");
    }

    // Dịch vụ không có biểu tượng; danh mục và tiện ích giữ nguyên biểu tượng đang có
    const icon = item && "icon" in item ? item.icon : null;
    const base = { name: name.trim(), icon, isActive, sortOrder: order };
    setPending(true);
    setError("");
    const id = item?.id ?? null;
    const result = await (
      kind === "category"
        ? saveSportCategory(id, {
            ...base,
            description: toText(description),
            imageId: image?.id ?? null,
            isOutdoor,
          })
        : kind === "service"
          ? saveCourtService(id, {
              name: base.name,
              description: toText(description),
              price: money,
              unit: toText(unit),
              isActive,
              sortOrder: order,
              warehouseItemId: warehouseItemId ? Number(warehouseItemId) : null,
            })
          : saveCourtAmenity(id, base)
    ).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    onDone();
  };

  return (
    // Render qua portal, nằm ngoài layout admin nên phải tự gắn font
    <DialogContent className={cn(brandFont.className, "rounded-3xl p-0 sm:max-w-md")}>
      <form onSubmit={submit} noValidate>
        <DialogHeader className="border-b px-6 py-5 text-left">
          <DialogTitle className="text-lg font-semibold">
            {item ? `Sửa ${label}` : LABEL[kind].add}
          </DialogTitle>
          <DialogDescription>{LABEL[kind].hint}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5 px-6 py-5">
          <TextField label={`Tên ${label}`} value={name} onChange={setName} maxLength={255} />
          {kind === "service" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                label="Giá"
                value={price}
                onChange={setPrice}
                inputMode="numeric"
                suffix="đ"
              />
              <TextField
                label="Đơn vị tính"
                value={unit}
                onChange={setUnit}
                maxLength={50}
                placeholder="lượt, chai, giờ…"
              />
            </div>
          )}
          {kind === "service" && (
            <SelectField
              label="Vật tư cho thuê kèm (tuỳ chọn)"
              hint="Chọn vật tư trong kho nếu đây là dịch vụ thuê dụng cụ: đơn có dịch vụ này sẽ ghi lượt mượn, kiểm tồn khả dụng và tự trả khi đơn kết thúc."
              value={warehouseItemId}
              clearLabel="Không gắn vật tư"
              placeholder="Không gắn vật tư"
              options={rentableItems.map((entry) => ({
                value: String(entry.id),
                label: entry.name,
              }))}
              onChange={setWarehouseItemId}
            />
          )}
          {kind === "category" && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Ảnh (tuỳ chọn)</span>
              <div className="flex items-center gap-4">
                <RoomThumb name={name || "Danh mục"} color={null} imageUrl={image?.url} size={72} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setLibraryOpen(true)}
                    className="h-11 rounded-xl px-4"
                  >
                    <FolderOpen aria-hidden />
                    {image ? "Đổi ảnh" : "Chọn từ thư viện"}
                  </Button>
                  {image && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setImage(null)}
                      className="h-11 rounded-xl px-4"
                    >
                      <X aria-hidden />
                      Bỏ ảnh
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Chọn ảnh đã tải lên ở mục Thư viện ảnh. Không bắt buộc.
              </p>
              <RoomPhotoLibrary
                single
                open={libraryOpen}
                onOpenChange={setLibraryOpen}
                existingIds={new Set(image ? [image.id] : [])}
                onPick={(images) => {
                  const picked = images[0];
                  if (picked) setImage({ id: picked.id, url: thumbUrl(picked) });
                }}
              />
            </div>
          )}
          {kind !== "amenity" && (
            <TextAreaField
              label="Mô tả"
              value={description}
              onChange={setDescription}
              rows={3}
              maxLength={kind === "service" ? 2000 : 5000}
            />
          )}
          <TextField
            label="Thứ tự hiển thị"
            value={sortOrder}
            onChange={setSortOrder}
            inputMode="numeric"
            hint="Số nhỏ hiện trước."
          />
          {kind === "category" && (
            <SwitchRow
              label="Sân ngoài trời"
              description="Đơn của sân ngoài trời được hoàn tiền hoặc đổi lịch khi trời mưa (admin xử lý từng đơn)."
              checked={isOutdoor}
              onCheckedChange={setIsOutdoor}
            />
          )}
          <SwitchRow
            label="Đang dùng"
            description={`Tắt thì không chọn được ${label} này cho sân mới.`}
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button
            type="submit"
            disabled={pending}
            aria-busy={pending}
            className="h-12 w-full rounded-xl text-base sm:w-auto sm:px-6"
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            {item ? "Lưu" : "Thêm"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
