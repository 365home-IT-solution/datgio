"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { deleteBanner, saveBanner } from "@/app/admin/actions";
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
import type { AppBanner } from "@/types/admin";
import { ImageField, type PickedImage } from "./image-field";
import { SwitchRow, TextAreaField, TextField } from "./form-fields";

/** Thêm hoặc sửa banner (như BannerResource của 365sport): ảnh từ thư viện, đường dẫn khi bấm, thứ tự và bật tắt */
export function BannerDialog({ banner }: { banner: AppBanner | null }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(banner?.title ?? "");
  const [description, setDescription] = useState(banner?.description ?? "");
  const [url, setUrl] = useState(banner?.url ?? "");
  const [sortOrder, setSortOrder] = useState(String(banner?.sortOrder ?? 0));
  const [isActive, setIsActive] = useState(banner?.isActive ?? true);
  const [image, setImage] = useState<PickedImage | null>(
    banner?.imageId ? { id: banner.imageId, url: banner.imageUrl } : null,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!image) return setError("Chọn ảnh cho banner.");
    setSaving(true);
    setError("");
    const result = await saveBanner(banner?.id ?? null, {
      title: title.trim(),
      description: description.trim(),
      url: url.trim(),
      imageId: image.id,
      sortOrder: Number(sortOrder) || 0,
      isActive,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được banner. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const remove = async () => {
    if (!banner || !window.confirm("Xoá banner này?")) return;
    setSaving(true);
    const result = await deleteBanner(banner.id).catch(() => null);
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
          // Mở lại thì các ô về giá trị gốc (banner mới thì để trống), không giữ lần nhập trước
          setTitle(banner?.title ?? "");
          setDescription(banner?.description ?? "");
          setUrl(banner?.url ?? "");
          setSortOrder(String(banner?.sortOrder ?? 0));
          setIsActive(banner?.isActive ?? true);
          setImage(banner?.imageId ? { id: banner.imageId, url: banner.imageUrl } : null);
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {banner ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label="Sửa banner"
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
            Thêm banner
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}>
        <DialogHeader>
          <DialogTitle>{banner ? "Sửa banner" : "Thêm banner"}</DialogTitle>
          <DialogDescription>
            Banner hiện ở trang chủ app và website qua khối banner của trang app.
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
            label="Ảnh banner"
            hint="Chọn ảnh đã tải lên ở mục Thư viện ảnh."
            value={image}
            onChange={setImage}
          />
          <TextField label="Tiêu đề" value={title} onChange={setTitle} maxLength={255} />
          <TextAreaField
            label="Mô tả"
            value={description}
            onChange={setDescription}
            rows={3}
            maxLength={2000}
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
          <SwitchRow
            label="Đang hiển thị"
            description="Tắt thì banner không hiện ở app và website."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="sm:justify-between">
            {banner ? (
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
