"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { deletePopup, savePopup } from "@/app/admin/actions";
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
import type { AppPopup } from "@/types/admin";
import { ImageField, type PickedImage } from "./image-field";
import { TextField } from "./form-fields";

/** Thêm hoặc sửa ảnh popup chào (như ManagePopups của 365sport): ảnh, đường dẫn khi bấm, thứ tự */
export function PopupDialog({ popup }: { popup: AppPopup | null }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(popup?.url ?? "");
  const [sortOrder, setSortOrder] = useState(String(popup?.sortOrder ?? 0));
  const [image, setImage] = useState<PickedImage | null>(
    popup?.imageId ? { id: popup.imageId, url: popup.imageUrl } : null,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!image) return setError("Chọn ảnh cho popup.");
    setSaving(true);
    setError("");
    const result = await savePopup(popup?.id ?? null, {
      url: url.trim(),
      imageId: image.id,
      sortOrder: Number(sortOrder) || 0,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được popup. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const remove = async () => {
    if (!popup || !window.confirm("Xoá ảnh popup này?")) return;
    setSaving(true);
    const result = await deletePopup(popup.id).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setUrl(popup?.url ?? "");
          setSortOrder(String(popup?.sortOrder ?? 0));
          setImage(popup?.imageId ? { id: popup.imageId, url: popup.imageUrl } : null);
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {popup ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label="Sửa popup"
          >
            <Pencil aria-hidden />
            Sửa
          </Button>
        ) : (
          <Button
            type="button"
            className="h-10 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
          >
            <Plus aria-hidden />
            Thêm popup
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}>
        <DialogHeader>
          <DialogTitle>{popup ? "Sửa popup" : "Thêm popup"}</DialogTitle>
          <DialogDescription>
            Các ảnh popup hiện lần lượt khi khách mở app hoặc website, theo thứ tự đã sắp xếp.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <ImageField
            label="Ảnh popup"
            hint="Chọn ảnh đã tải lên ở mục Thư viện ảnh."
            value={image}
            onChange={setImage}
          />
          <TextField
            label="Đường dẫn khi bấm"
            value={url}
            onChange={setUrl}
            maxLength={500}
            hint="Bắt đầu bằng https:// hoặc /, bỏ trống nếu không có."
          />
          <TextField
            label="Thứ tự hiển thị"
            inputMode="numeric"
            value={sortOrder}
            onChange={(next) => setSortOrder(next.replace(/\D/g, ""))}
            hint="Số nhỏ hiện trước."
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="sm:justify-between">
            {popup ? (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                className="h-11 rounded-full text-destructive"
                onClick={() => void remove()}
              >
                Xoá
              </Button>
            ) : (
              <span />
            )}
            <span className="flex gap-2">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={saving}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </span>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
