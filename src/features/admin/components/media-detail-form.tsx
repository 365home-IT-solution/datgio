"use client";

import { ExternalLink, ImageOff, Trash2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { deleteMedia, loadMediaUsage, saveMedia } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { TextAreaField, TextField } from "@/features/admin/components/form-fields";
import { StatusPill } from "@/features/admin/components/list-ui";
import { formatDateTime } from "@/features/admin/format";
import {
  ALT_MAX,
  CAPTION_MAX,
  folderLabel,
  formatBytes,
  MEDIA_SIZES,
  TITLE_MAX,
} from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaListItem, MediaUsage } from "@/types/admin";

const KIND_LABEL: Record<MediaUsage["kind"], string> = {
  room: "Phòng",
  post: "Bài viết",
  seo: "SEO",
  other: "Khác",
};

const counter = (value: string, max: number) => `${value.length}/${max} ký tự`;

/** Nội dung ngăn chi tiết ảnh: xem trước, sửa thẻ SEO, 3 cỡ, nơi đang dùng, xoá. */
export function MediaDetailForm({
  item,
  onDeleted,
}: {
  item: MediaListItem;
  onDeleted: () => void;
}) {
  const [altText, setAltText] = useState(item.altText ?? "");
  const [title, setTitle] = useState(item.title ?? "");
  const [caption, setCaption] = useState(item.caption ?? "");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [usage, setUsage] = useState<MediaUsage[] | null>(null);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();
  const ready = item.status === "completed";
  const preview = item.urls.medium ?? item.urls.large ?? item.urls.thumb;

  useEffect(() => {
    let cancelled = false;
    void loadMediaUsage(item.id).then((rows) => {
      if (!cancelled) setUsage(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [item.id]);

  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setMessage(null);
  };

  const save = () =>
    startSave(async () => {
      const result = await saveMedia(item.id, { altText, title, caption });
      setMessage(
        result.ok ? { text: "Đã lưu thay đổi.", ok: true } : { text: result.message, ok: false },
      );
    });

  const remove = () =>
    startDelete(async () => {
      const result = await deleteMedia(item.id);
      if (result.ok) onDeleted();
      else setMessage({ text: result.message, ok: false });
    });

  const inUse = item.isUsed || (usage?.length ?? 0) > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
      <div className="relative flex aspect-[4/3] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted">
        {preview ? (
          <Image
            src={preview}
            alt={item.altText ?? ""}
            fill
            unoptimized
            sizes="(min-width: 640px) 28rem, 100vw"
            className={cn(item.folder === "amenities" ? "object-contain p-6" : "object-cover")}
          />
        ) : (
          <ImageOff aria-hidden className="size-10 text-muted-foreground" strokeWidth={1.5} />
        )}
      </div>

      {item.status === "failed" && (
        <p
          role="alert"
          className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {item.errorMessage ?? "Xử lý ảnh lỗi."} Hãy xoá ảnh này và tải lại.
        </p>
      )}
      {item.status === "processing" && (
        <p className="rounded-2xl bg-warning/20 px-4 py-3 text-sm">
          Worker đang nén ảnh sang WebP, vài giây nữa là xong.
        </p>
      )}

      {ready && (
        <section aria-labelledby="media-seo" className="flex flex-col gap-4">
          <h3 id="media-seo" className="text-base font-semibold">
            Thẻ SEO của ảnh
          </h3>
          <TextAreaField
            label="Alt (mô tả ảnh)"
            rows={2}
            maxLength={ALT_MAX}
            value={altText}
            onChange={edit(setAltText)}
            hint={`Mô tả ảnh có từ khoá, người dùng đọc màn hình sẽ nghe câu này. ${counter(altText, ALT_MAX)}`}
          />
          <TextField
            label="Title (hiện khi rê chuột)"
            maxLength={TITLE_MAX}
            value={title}
            onChange={edit(setTitle)}
            hint={counter(title, TITLE_MAX)}
          />
          <TextAreaField
            label="Caption (chú thích dưới ảnh)"
            rows={3}
            maxLength={CAPTION_MAX}
            value={caption}
            onChange={edit(setCaption)}
            hint={counter(caption, CAPTION_MAX)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={save} disabled={saving}>
              {saving ? "Đang lưu…" : "Lưu thay đổi"}
            </Button>
            {message && (
              <span
                role={message.ok ? "status" : "alert"}
                className={cn("text-sm", message.ok ? "text-muted-foreground" : "text-destructive")}
              >
                {message.text}
              </span>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="media-info" className="flex flex-col gap-3">
        <h3 id="media-info" className="text-base font-semibold">
          Thông tin tệp
        </h3>
        <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Tên gốc</dt>
          <dd className="truncate">{item.originalName ?? "—"}</dd>
          <dt className="text-muted-foreground">Thư mục</dt>
          <dd>{folderLabel(item.folder)}</dd>
          <dt className="text-muted-foreground">Kích thước</dt>
          <dd>
            {item.width && item.height ? `${item.width} × ${item.height} px` : "—"}
            {item.size > 0 && ready && ` · ${formatBytes(item.size)}`}
          </dd>
          <dt className="text-muted-foreground">Tải lên</dt>
          <dd>
            {formatDateTime(item.createdAt)}
            {item.uploaderName && ` bởi ${item.uploaderName}`}
          </dd>
          <dt className="text-muted-foreground">Mã kiểm tra</dt>
          <dd className="truncate font-mono text-xs">{item.checksum ?? "—"}</dd>
        </dl>
      </section>

      {ready && (
        <section aria-labelledby="media-sizes" className="flex flex-col gap-3">
          <h3 id="media-sizes" className="text-base font-semibold">
            3 cỡ WebP (srcset)
          </h3>
          <ul className="flex flex-col gap-1.5">
            {MEDIA_SIZES.map((size) => {
              const url = item.urls[size.key];
              return (
                <li
                  key={size.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{size.width}px</span>
                    <span className="block truncate text-xs text-muted-foreground">{size.use}</span>
                  </span>
                  {url && (
                    <Button asChild variant="ghost" size="sm" className="shrink-0">
                      <a href={url} target="_blank" rel="noreferrer">
                        Mở ảnh
                        <ExternalLink aria-hidden />
                      </a>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="media-usage" className="flex flex-col gap-3">
        <h3 id="media-usage" className="text-base font-semibold">
          Đang dùng ở
        </h3>
        {usage === null ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : usage.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Chưa gắn vào đâu. Ảnh chưa dùng sẽ được dọn tự động sau một thời gian.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {usage.map((entry, index) => (
              <li
                key={`${entry.kind}-${entry.name}-${index}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-2.5 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{entry.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {entry.collection} · vị trí {entry.position}
                  </span>
                </span>
                <StatusPill>{KIND_LABEL[entry.kind]}</StatusPill>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-col gap-2 border-t pt-5">
        <Button
          type="button"
          variant="outline"
          disabled={inUse || deleting || item.status === "processing"}
          onClick={remove}
          className="w-fit text-destructive hover:text-destructive"
        >
          <Trash2 aria-hidden />
          {deleting ? "Đang xoá…" : "Xoá ảnh"}
        </Button>
        {inUse && (
          <p className="text-xs text-muted-foreground">
            Ảnh đang được dùng, hãy gỡ khỏi phòng hoặc bài viết trước khi xoá.
          </p>
        )}
      </div>
    </div>
  );
}
