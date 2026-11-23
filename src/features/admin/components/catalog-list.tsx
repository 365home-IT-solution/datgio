"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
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
import { saveAmenity, saveRoomType } from "@/app/admin/actions";
import { brandFont } from "@/config/fonts";
import { toAmount } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { Amenity, RoomType } from "@/types/admin";
import { SwitchRow, TextField } from "./form-fields";

type Item = RoomType | Amenity;
type Kind = "roomType" | "amenity";

const LABEL: Record<Kind, { one: string; add: string }> = {
  roomType: { one: "loại phòng", add: "Thêm loại phòng" },
  amenity: { one: "tiện ích", add: "Thêm tiện ích" },
};

const isAmenity = (item: Item): item is Amenity => "type" in item;

/**
 * Danh mục loại phòng hoặc tiện ích: các dòng (tên, nhóm, số phòng dùng, trạng thái), bấm "Sửa" hay
 * "Thêm" mở hộp thoại. Tiện ích hiện theo nhóm (`amenity_type`).
 */
export function CatalogList({ kind, items }: { kind: Kind; items: Item[] }) {
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const types = [...new Set(items.filter(isAmenity).map((a) => a.type))];

  const groups =
    kind === "amenity"
      ? types.map((type) => ({
          title: type,
          items: items.filter((i) => isAmenity(i) && i.type === type),
        }))
      : [{ title: "", items }];

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <p className="rounded-2xl border px-6 py-10 text-center text-muted-foreground">
          Chưa có {LABEL[kind].one} nào.
        </p>
      ) : (
        groups.map((group) => (
          <div key={group.title || "all"} className="flex flex-col gap-1">
            {group.title && <h3 className="px-0 pt-2 font-medium">{group.title}</h3>}
            <ul className="divide-y rounded-2xl border">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-center gap-4 px-5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {item.roomCount} phòng đang dùng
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
          </div>
        ))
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
            types={types}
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
  types,
  onDone,
}: {
  kind: Kind;
  item: Item | null;
  types: string[];
  onDone: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [type, setType] = useState(item && isAmenity(item) ? item.type : (types[0] ?? ""));
  const [sortOrder, setSortOrder] = useState(String(item?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(item?.isActive ?? true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const label = LABEL[kind].one;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const order = toAmount(sortOrder) ?? 0;
    if (name.trim().length < 2) return setError(`Vui lòng nhập tên ${label}.`);
    if (kind === "amenity" && !type.trim()) return setError("Vui lòng nhập nhóm tiện ích.");
    if (!Number.isInteger(order) || order < 0) return setError("Thứ tự là số nguyên từ 0.");

    const base = { name: name.trim(), icon: item?.icon ?? null, isActive, sortOrder: order };
    setPending(true);
    setError("");
    const result = await (
      kind === "amenity"
        ? saveAmenity(item?.id ?? null, { ...base, type: type.trim() })
        : saveRoomType(item?.id ?? null, base)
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
          <DialogDescription>
            {kind === "amenity"
              ? "Tiện ích hiện theo nhóm khi chọn cho phòng."
              : "Dùng để phân loại phòng trên website."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5 px-6 py-5">
          <TextField label={`Tên ${label}`} value={name} onChange={setName} maxLength={255} />
          {kind === "amenity" && (
            <>
              <TextField
                label="Nhóm"
                value={type}
                onChange={setType}
                list="amenity-types"
                placeholder="Cơ bản, Phòng tắm, Giải trí…"
                hint="Chọn nhóm có sẵn hoặc gõ tên nhóm mới."
              />
              <datalist id="amenity-types">
                {types.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </>
          )}
          <TextField
            label="Thứ tự hiển thị"
            value={sortOrder}
            onChange={setSortOrder}
            inputMode="numeric"
            hint="Số nhỏ hiện trước."
          />
          <SwitchRow
            label="Đang dùng"
            description={`Tắt thì không chọn được ${label} này cho phòng mới.`}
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
