"use client";

import { ArrowDown, ArrowUp, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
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
import { TextField } from "@/features/admin/components/form-fields";
import { deleteAppNotice, saveAppNotice } from "@/features/app-notice/actions";
import type { AppNotice, AppNoticeItem } from "@/types/app-notice";

const MAX_ITEMS = 30;

/** Hộp thoại thêm hoặc sửa thông báo vào ứng dụng: tiêu đề chính, tiêu đề phụ, danh sách mục (ảnh và tiêu đề) sắp xếp được */
export function AppNoticeDialog({ notice }: { notice: AppNotice | null }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(notice?.title ?? "");
  const [description, setDescription] = useState(notice?.description ?? "");
  const [items, setItems] = useState<AppNoticeItem[]>(notice?.items ?? []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const patch = (index: number, change: Partial<AppNoticeItem>) =>
    setItems((list) => list.map((item, i) => (i === index ? { ...item, ...change } : item)));
  const move = (index: number, step: -1 | 1) =>
    setItems((list) => {
      const target = index + step;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const submit = async () => {
    if (!title.trim()) return setError("Nhập tiêu đề chính.");
    if (items.some((item) => !item.title.trim())) return setError("Mỗi mục cần có tiêu đề.");
    setSaving(true);
    setError("");
    const result = await saveAppNotice(notice?.id ?? null, {
      title: title.trim(),
      description: description.trim() || null,
      items: items.map((item) => ({
        title: item.title.trim(),
        image: item.image?.trim() || null,
      })),
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được thông báo. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setTitle(notice?.title ?? "");
          setDescription(notice?.description ?? "");
          setItems(notice?.items ?? []);
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {notice ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa thông báo ${notice.title}`}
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
            Thêm thông báo
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={brandFont.className}>
        <DialogHeader>
          <DialogTitle>{notice ? "Sửa thông báo" : "Thêm thông báo"}</DialogTitle>
          <DialogDescription>
            Nội dung hiện trong ứng dụng của khách. Ứng dụng đọc theo mã thông báo.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto px-1"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField label="Tiêu đề chính" value={title} onChange={setTitle} maxLength={255} />
          <TextField
            label="Tiêu đề phụ"
            value={description}
            onChange={setDescription}
            maxLength={255}
          />
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">Danh sách nội dung ({items.length})</p>
            {items.map((item, index) => (
              <div key={index} className="flex flex-col gap-3 rounded-2xl border p-3">
                <TextField
                  label={`Mục ${index + 1}: tiêu đề`}
                  value={item.title}
                  onChange={(value) => patch(index, { title: value })}
                  maxLength={255}
                />
                <TextField
                  label="Đường dẫn ảnh"
                  value={item.image ?? ""}
                  onChange={(value) => patch(index, { image: value })}
                  maxLength={500}
                  hint="Lấy từ thư viện ảnh, có thể để trống."
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 rounded-full px-3"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Đưa mục ${index + 1} lên`}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 rounded-full px-3"
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Đưa mục ${index + 1} xuống`}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 rounded-full px-3 text-destructive"
                    onClick={() => setItems((list) => list.filter((_, i) => i !== index))}
                    aria-label={`Xoá mục ${index + 1}`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={items.length >= MAX_ITEMS}
              onClick={() => setItems((list) => [...list, { title: "", image: null }])}
              className="h-10 self-start rounded-full"
            >
              <Plus aria-hidden />
              Thêm nội dung
            </Button>
          </div>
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
              disabled={saving}
              className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              {saving && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Xoá thông báo ngay trên dòng danh sách */
export function AppNoticeDelete({ notice }: { notice: AppNotice }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    if (!window.confirm(`Xoá thông báo "${notice.title}"?`)) return;
    setPending(true);
    setError("");
    const result = await deleteAppNotice(notice.id).catch(() => null);
    setPending(false);
    if (!result) setError("Không xoá được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void remove()}
        className="h-9 rounded-full px-3 text-sm text-destructive"
        aria-label={`Xoá thông báo ${notice.title}`}
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
        Xoá
      </Button>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
