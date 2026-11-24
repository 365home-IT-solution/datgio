"use client";

import {
  ArrowLeft,
  ArrowRight,
  FolderOpen,
  ImagePlus,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Upload,
  RotateCw,
  Star,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import type { MediaImage, MediaListItem } from "@/types/admin";
import { TextAreaField, TextField } from "./form-fields";
import { RoomPhotoLibrary } from "./room-photo-library";

/** Ảnh trong form: chờ tới lượt → đang tải lên → backend xử lý → xong (hoặc lỗi) */
export type RoomPhoto = {
  key: string;
  /** Id `media_files`; null khi chưa tải lên xong */
  id: number | null;
  status: "queued" | "uploading" | "processing" | "completed" | "failed";
  /** Ảnh xem trước tạm từ máy (object URL) trong lúc chờ */
  preview: string | null;
  url: string | null;
  altText: string;
  title: string;
  caption: string;
  error?: string;
  file?: File;
};

const MAX_FILES_PER_PICK = 20;
const MAX_BYTES = 15 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
/** Số ảnh tải lên cùng lúc (các ảnh còn lại xếp hàng, xong ảnh nào kéo ảnh tiếp theo vào) */
const CONCURRENCY = 4;
const POLL_MS = 1200;
const POLL_LIMIT = 100;

let nextKey = 0;
const newKey = () => `p${Date.now()}-${nextKey++}`;

export const photoFromMedia = (image: MediaImage): RoomPhoto => ({
  key: `m${image.id}`,
  id: image.id,
  status: image.status,
  preview: null,
  url: image.urls.medium ?? image.urls.large,
  altText: image.altText ?? "",
  title: image.title ?? "",
  caption: image.caption ?? "",
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readMessage(response: Response, fallback: string) {
  const data = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof data?.message === "string" ? data.message : fallback;
}

/**
 * Mục "Ảnh" của form phòng, theo trình soạn ảnh của Airbnb: ảnh đầu là ảnh bìa (ô lớn), kéo thả để đổi
 * thứ tự, mỗi ảnh có menu (đặt làm bìa, chuyển trước / sau, sửa mô tả, xoá). Tải lên qua
 * `/api/admin/media` (tối đa 4 ảnh cùng lúc), rồi hỏi `/api/admin/media/:id` tới khi worker xử lý xong.
 * Có thể thêm ảnh theo hai cách: tải từ máy, hoặc chọn ảnh đã có trong thư viện (`RoomPhotoLibrary`).
 */
export function RoomPhotos({
  photos,
  onChange,
  folder = "rooms",
}: {
  photos: RoomPhoto[];
  onChange: (update: (current: RoomPhoto[]) => RoomPhoto[]) => void;
  /** Thư mục ảnh khi tải lên: `rooms` cho phòng, `courts` cho sân */
  folder?: "rooms" | "courts";
}) {
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<RoomPhoto[]>([]);
  const active = useRef(0);
  const [dragOver, setDragOver] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<RoomPhoto | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const patch = (key: string, changes: Partial<RoomPhoto>) =>
    onChange((list) => list.map((p) => (p.key === key ? { ...p, ...changes } : p)));

  // Thu hồi ảnh xem trước tạm khi rời trang
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function poll(key: string, id: number) {
    for (let i = 0; i < POLL_LIMIT; i++) {
      await sleep(POLL_MS);
      const response = await fetch(`/api/admin/media/${id}`, { cache: "no-store" }).catch(
        () => null,
      );
      if (!response?.ok) continue;
      const image = (await response.json()) as MediaImage;
      if (image.status === "completed") {
        return patch(key, { status: "completed", url: image.urls.medium ?? image.urls.large });
      }
      if (image.status === "failed") {
        return patch(key, { status: "failed", error: "Xử lý ảnh lỗi, vui lòng tải lại." });
      }
    }
    patch(key, { status: "failed", error: "Xử lý ảnh quá lâu, vui lòng tải lại." });
  }

  async function upload(photo: RoomPhoto) {
    patch(photo.key, { status: "uploading" });
    const body = new FormData();
    body.append("folder", folder);
    body.append("file", photo.file as File);
    try {
      const response = await fetch("/api/admin/media", { method: "POST", body });
      if (!response.ok) {
        patch(photo.key, {
          status: "failed",
          error: await readMessage(response, "Không tải được ảnh lên."),
        });
        return;
      }
      const image = (await response.json()) as MediaImage;
      patch(photo.key, { id: image.id, status: image.status, error: undefined });
      if (image.status === "completed") {
        patch(photo.key, { url: image.urls.medium ?? image.urls.large });
      } else if (image.status === "processing") {
        void poll(photo.key, image.id);
      }
    } catch {
      patch(photo.key, { status: "failed", error: "Mất kết nối, vui lòng thử lại." });
    }
  }

  /** Chạy tối đa CONCURRENCY lượt tải lên; xong lượt nào thì lấy ảnh kế tiếp trong hàng đợi */
  function pump() {
    while (active.current < CONCURRENCY && queue.current.length > 0) {
      const next = queue.current.shift() as RoomPhoto;
      active.current++;
      void upload(next).finally(() => {
        active.current--;
        pump();
      });
    }
  }

  function addFiles(list: FileList | File[]) {
    const files = [...list];
    const images = files.filter((file) => ACCEPT.split(",").includes(file.type));
    const small = images.filter((file) => file.size <= MAX_BYTES);
    const accepted = small.slice(0, MAX_FILES_PER_PICK);
    const skipped = [
      files.length > images.length &&
        `${files.length - images.length} tệp không phải ảnh JPG, PNG, WebP, AVIF`,
      images.length > small.length && `${images.length - small.length} ảnh quá 15 MB`,
      small.length > accepted.length &&
        `${small.length - accepted.length} ảnh vượt quá ${MAX_FILES_PER_PICK} ảnh mỗi lần`,
    ].filter(Boolean);
    setNotice(skipped.length ? `Đã bỏ qua ${skipped.join("; ")}.` : "");
    const added = accepted.map((file): RoomPhoto => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return {
        key: newKey(),
        id: null,
        status: "queued",
        preview,
        url: null,
        altText: "",
        title: "",
        caption: "",
        file,
      };
    });
    if (added.length === 0) return;
    onChange((current) => [...current, ...added]);
    queue.current.push(...added);
    pump();
  }

  /** Ảnh chọn từ thư viện đã xử lý xong nên thêm thẳng, bỏ qua ảnh đã có trong phòng */
  function addFromLibrary(images: MediaListItem[]) {
    onChange((current) => {
      const have = new Set(current.map((p) => p.id));
      const added = images.filter((image) => !have.has(image.id)).map(photoFromMedia);
      return added.length > 0 ? [...current, ...added] : current;
    });
  }

  function retry(photo: RoomPhoto) {
    if (!photo.file) return;
    patch(photo.key, { status: "queued", error: undefined, id: null });
    queue.current.push({ ...photo, status: "queued" });
    pump();
  }

  const move = (key: string, to: number) =>
    onChange((list) => {
      const from = list.findIndex((p) => p.key === key);
      if (from < 0 || to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });

  const remove = (key: string) => onChange((list) => list.filter((p) => p.key !== key));

  // Kéo thả: tệp từ máy → tải lên; ô ảnh → đổi thứ tự
  const isFileDrag = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

  return (
    <div
      onDragOver={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false);
      }}
      onDrop={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setDragOver(false);
        addFiles(event.dataTransfer.files);
      }}
      className={cn(
        "flex flex-col gap-4 rounded-3xl transition-colors",
        dragOver && "bg-primary/5 ring-2 ring-primary ring-offset-8 ring-offset-background",
      )}
    >
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files);
          event.target.value = "";
        }}
      />

      {photos.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-3xl border-2 border-dashed px-6 py-14 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-muted">
            <ImagePlus aria-hidden className="size-7" strokeWidth={1.75} />
          </span>
          <div>
            <p className="text-lg font-semibold">Kéo thả ảnh vào đây</p>
            <p className="mt-1 text-muted-foreground">
              JPG, PNG, WebP hoặc AVIF · tối đa 15 MB mỗi ảnh · tối đa {MAX_FILES_PER_PICK} ảnh mỗi
              lần
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => input.current?.click()}
              className="h-12 rounded-xl px-6 text-base font-semibold"
            >
              <Upload aria-hidden />
              Chọn ảnh từ máy
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setLibraryOpen(true)}
              className="h-12 rounded-xl px-6 text-base font-semibold"
            >
              <FolderOpen aria-hidden />
              Chọn từ thư viện
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => (
            <li
              key={photo.key}
              draggable={photo.status === "completed"}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                setDragKey(photo.key);
              }}
              onDragEnd={() => setDragKey(null)}
              onDragOver={(event) => {
                if (!dragKey || isFileDrag(event)) return;
                event.preventDefault();
              }}
              onDrop={(event) => {
                if (!dragKey || isFileDrag(event)) return;
                event.preventDefault();
                move(dragKey, index);
                setDragKey(null);
              }}
              className={cn(
                "group relative overflow-hidden rounded-2xl bg-muted",
                index === 0
                  ? "col-span-2 row-span-2 aspect-square sm:aspect-auto"
                  : "aspect-square",
                photo.status === "completed" && "cursor-grab active:cursor-grabbing",
                dragKey === photo.key && "opacity-40",
              )}
            >
              <PhotoTile
                photo={photo}
                index={index}
                count={photos.length}
                onEdit={() => setEditing(photo)}
                onMove={(to) => move(photo.key, to)}
                onRemove={() => remove(photo.key)}
                onRetry={() => retry(photo)}
              />
            </li>
          ))}
          <li className="aspect-square">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="size-full flex-col gap-2 rounded-2xl border-2 border-dashed text-base font-medium [&_svg]:size-6"
                >
                  <Plus aria-hidden />
                  Thêm ảnh
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="center"
                className={cn(brandFont.className, "w-56 rounded-xl p-1.5")}
              >
                <DropdownMenuItem
                  onSelect={() => input.current?.click()}
                  className="h-10 rounded-lg"
                >
                  <Upload aria-hidden />
                  Chọn ảnh từ máy
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLibraryOpen(true)} className="h-10 rounded-lg">
                  <FolderOpen aria-hidden />
                  Chọn từ thư viện
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        </ul>
      )}

      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}

      <RoomPhotoLibrary
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        existingIds={new Set(photos.flatMap((p) => (p.id === null ? [] : [p.id])))}
        onPick={addFromLibrary}
        // Backend chỉ nhận ảnh của đúng loại này hoặc ảnh thư mục Khác
        roots={[folder, "other"]}
      />

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <PhotoDialog
            key={editing.key}
            photo={editing}
            onSave={(changes) => {
              patch(editing.key, changes);
              setEditing(null);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function PhotoTile({
  photo,
  index,
  count,
  onEdit,
  onMove,
  onRemove,
  onRetry,
}: {
  photo: RoomPhoto;
  index: number;
  count: number;
  onEdit: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onRetry: () => void;
}) {
  const src = photo.url ?? photo.preview;
  const busy = photo.status !== "completed" && photo.status !== "failed";

  return (
    <>
      {src && (
        <Image
          src={src}
          alt={photo.altText || `Ảnh phòng ${index + 1}`}
          fill
          unoptimized
          sizes="(min-width: 1024px) 25vw, 50vw"
          draggable={false}
          className={cn(
            "object-cover",
            busy && "opacity-60",
            photo.status === "failed" && "opacity-30",
          )}
        />
      )}

      {index === 0 && photo.status === "completed" && (
        <span className="absolute top-3 left-3 rounded-full bg-background px-3 py-1 text-sm font-semibold shadow-sm">
          Ảnh bìa
        </span>
      )}

      {busy && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/40 text-sm font-medium">
          <LoaderCircle aria-hidden className="size-6 animate-spin" />
          {photo.status === "queued"
            ? "Đang chờ"
            : photo.status === "uploading"
              ? "Đang tải lên"
              : "Đang xử lý"}
        </span>
      )}

      {photo.status === "failed" && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-sm">
          <TriangleAlert aria-hidden className="size-6 text-destructive" />
          <span className="font-medium text-destructive">{photo.error ?? "Tải ảnh lỗi"}</span>
          <span className="flex gap-2">
            {photo.file && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="rounded-full bg-background"
              >
                <RotateCw aria-hidden />
                Thử lại
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRemove}
              className="rounded-full bg-background"
            >
              Xoá
            </Button>
          </span>
        </span>
      )}

      {photo.status === "completed" && (
        <>
          {!photo.altText && (
            <span className="absolute bottom-3 left-3 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-medium">
              Chưa có mô tả
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Tuỳ chọn ảnh ${index + 1}`}
                className="absolute top-3 right-3 size-8 rounded-full bg-background/95 shadow-sm"
              >
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className={cn(brandFont.className, "w-56 rounded-xl p-1.5")}
            >
              <DropdownMenuItem onSelect={onEdit} className="h-10 rounded-lg">
                <Pencil aria-hidden />
                Sửa mô tả ảnh (SEO)
              </DropdownMenuItem>
              {index > 0 && (
                <DropdownMenuItem onSelect={() => onMove(0)} className="h-10 rounded-lg">
                  <Star aria-hidden />
                  Đặt làm ảnh bìa
                </DropdownMenuItem>
              )}
              {index > 0 && (
                <DropdownMenuItem onSelect={() => onMove(index - 1)} className="h-10 rounded-lg">
                  <ArrowLeft aria-hidden />
                  Chuyển lên trước
                </DropdownMenuItem>
              )}
              {index < count - 1 && (
                <DropdownMenuItem onSelect={() => onMove(index + 1)} className="h-10 rounded-lg">
                  <ArrowRight aria-hidden />
                  Chuyển ra sau
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={onRemove}
                className="h-10 rounded-lg"
              >
                <Trash2 aria-hidden />
                Xoá ảnh
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </>
  );
}

/** Thông tin SEO của ảnh: alt (quan trọng nhất), title, chú thích (figcaption) */
function PhotoDialog({
  photo,
  onSave,
}: {
  photo: RoomPhoto;
  onSave: (changes: Pick<RoomPhoto, "altText" | "title" | "caption">) => void;
}) {
  const [altText, setAltText] = useState(photo.altText);
  const [title, setTitle] = useState(photo.title);
  const [caption, setCaption] = useState(photo.caption);
  const src = photo.url ?? photo.preview;

  return (
    <DialogContent className={cn(brandFont.className, "rounded-3xl p-0 sm:max-w-lg")}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // Hộp thoại render qua portal nhưng sự kiện React vẫn nổi lên form phòng bọc ngoài:
          // chặn lại để Enter ở đây không lưu luôn cả phòng
          event.stopPropagation();
          onSave({ altText: altText.trim(), title: title.trim(), caption: caption.trim() });
        }}
      >
        <DialogHeader className="border-b px-6 py-5 text-left">
          <DialogTitle className="text-lg font-semibold">Mô tả ảnh</DialogTitle>
          <DialogDescription>
            Giúp Google hiểu ảnh và người dùng trình đọc màn hình nghe được nội dung ảnh.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5 px-6 py-5">
          {src && (
            <span className="relative block aspect-video overflow-hidden rounded-2xl bg-muted">
              <Image src={src} alt="" fill unoptimized sizes="512px" className="object-cover" />
            </span>
          )}
          <TextField
            label="Mô tả ảnh (alt)"
            value={altText}
            onChange={setAltText}
            maxLength={255}
            placeholder="Phòng đôi có ban công nhìn ra sông Ninh Kiều"
            hint="Quan trọng nhất cho SEO: tả đúng nội dung ảnh, ngắn gọn, có địa điểm nếu hợp lý."
          />
          <TextField label="Tiêu đề (title)" value={title} onChange={setTitle} maxLength={255} />
          <TextAreaField
            label="Chú thích dưới ảnh"
            value={caption}
            onChange={setCaption}
            rows={2}
            maxLength={1000}
          />
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button type="submit" className="h-12 w-full rounded-xl text-base sm:w-auto sm:px-6">
            Xong
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
