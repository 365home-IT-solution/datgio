"use client";

import { ExternalLink, ImageOff, Monitor, Smartphone, Tablet, Trash2, Unlink } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import {
  deleteMedia,
  detachMediaUsage,
  generateMediaVariants,
  loadMediaUsage,
  saveMedia,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TextAreaField, TextField } from "@/features/admin/components/form-fields";
import { StatusPill } from "@/features/admin/components/list-ui";
import { useMediaFolders } from "@/features/admin/components/media-folders-context";
import { formatDateTime } from "@/features/admin/format";
import {
  ALT_MAX,
  CAPTION_MAX,
  folderTrail,
  formatBytes,
  MEDIA_SIZES,
  TITLE_MAX,
  VARIANT_SIZES,
} from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaListItem, MediaUsage, MediaVariantKey } from "@/types/admin";

const KIND_LABEL: Record<MediaUsage["kind"], string> = {
  room: "Phòng",
  court: "Sân thể thao",
  category: "Danh mục sân",
  post: "Bài viết",
  seo: "SEO",
  other: "Khác",
};

const VARIANT_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone } as const;

const counter = (value: string, max: number) => `${value.length}/${max} ký tự`;

/** Nội dung ngăn chi tiết ảnh: xem trước, sửa thẻ SEO, file ảnh, nơi đang dùng, xoá. */
export function MediaDetailForm({
  item,
  onDeleted,
}: {
  item: MediaListItem;
  onDeleted: () => void;
}) {
  const folders = useMediaFolders();
  const distinctUrls = new Set(Object.values(item.urls).filter(Boolean));
  const single = distinctUrls.size <= 1;
  const rows = single ? MEDIA_SIZES.slice(0, 1) : MEDIA_SIZES;
  const [altText, setAltText] = useState(item.altText ?? "");
  const [title, setTitle] = useState(item.title ?? "");
  const [caption, setCaption] = useState(item.caption ?? "");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [usage, setUsage] = useState<MediaUsage[] | null>(null);
  const [variants, setVariants] = useState(item.variants);
  const [variantNote, setVariantNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [generating, startGenerate] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);
  const [detaching, startDetach] = useTransition();
  const [usageNote, setUsageNote] = useState<{ text: string; ok: boolean } | null>(null);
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

  const missing = VARIANT_SIZES.filter((size) => !variants[size.key]);

  const makeVariants = (sizes: MediaVariantKey[], force: boolean) =>
    startGenerate(async () => {
      setVariantNote(null);
      const result = await generateMediaVariants([item.id], sizes, force);
      if (!result.ok) return setVariantNote({ text: result.message, ok: false });
      const first = result.data[0];
      if (first?.error) return setVariantNote({ text: first.error, ok: false });
      if (first?.image) setVariants(first.image.variants);
      setVariantNote({
        text: first?.created.length
          ? `Đã tạo ${first.created.length} kích thước.`
          : "Đã có đủ kích thước, không cần tạo thêm.",
        ok: true,
      });
    });

  const togglePick = (key: string) =>
    setPicked((current) =>
      current.includes(key) ? current.filter((value) => value !== key) : [...current, key],
    );

  const detach = () =>
    startDetach(async () => {
      setUsageNote(null);
      const result = await detachMediaUsage(item.id, picked);
      if (!result.ok) return setUsageNote({ text: result.message, ok: false });
      setUsage(await loadMediaUsage(item.id));
      setPicked([]);
      setUsageNote({ text: `Đã gỡ ảnh khỏi ${result.data.detached} nơi.`, ok: true });
    });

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

  const inUse = usage === null ? item.isUsed : usage.length > 0;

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
          {item.errorMessage ?? "Xử lý ảnh lỗi."} Hãy chuyển ảnh này vào thùng rác và tải lại.
        </p>
      )}
      {item.status === "processing" && (
        <p className="rounded-2xl bg-warning/20 px-4 py-3 text-sm">
          Worker đang lưu ảnh, vài giây nữa là xong.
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
          <dd>{folderTrail(item.folder, folders)}</dd>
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
            {single ? "File ảnh" : "3 cỡ WebP (ảnh cũ, srcset)"}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {rows.map((size) => {
              const url = item.urls[size.key];
              return (
                <li
                  key={size.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {single
                        ? `${item.width ?? "?"} × ${item.height ?? "?"}px`
                        : `${size.width}px`}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {single
                        ? `File gốc, giữ nguyên (không nén) · ${formatBytes(item.size)}`
                        : size.use}
                    </span>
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

      {ready && (
        <section aria-labelledby="media-variants" className="flex flex-col gap-3">
          <h3 id="media-variants" className="text-base font-semibold">
            Kích thước theo thiết bị
          </h3>
          <ul className="flex flex-col gap-1.5">
            {VARIANT_SIZES.map((size) => {
              const variant = variants[size.key];
              const Icon = VARIANT_ICON[size.key];
              return (
                <li
                  key={size.key}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4 py-2.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {size.label} · {size.width}px
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {variant
                          ? `${variant.width} × ${variant.height}px · ${formatBytes(variant.size)}${variant.original ? " · dùng file gốc" : ""}`
                          : "Chưa tạo"}
                      </span>
                    </span>
                  </span>
                  {variant ? (
                    <Button asChild variant="ghost" size="sm" className="shrink-0">
                      <a href={variant.url} target="_blank" rel="noreferrer">
                        Mở ảnh
                        <ExternalLink aria-hidden />
                      </a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      disabled={generating}
                      onClick={() => makeVariants([size.key], false)}
                    >
                      Tạo
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              disabled={generating || missing.length === 0}
              onClick={() => makeVariants([], false)}
            >
              {generating
                ? "Đang tạo…"
                : missing.length === 0
                  ? "Đã đủ 3 kích thước"
                  : `Tạo ${missing.length} kích thước còn thiếu`}
            </Button>
            {missing.length === 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={generating}
                onClick={() => makeVariants([], true)}
              >
                Tạo lại
              </Button>
            )}
            {variantNote && (
              <span
                role={variantNote.ok ? "status" : "alert"}
                className={cn(
                  "text-sm",
                  variantNote.ok ? "text-muted-foreground" : "text-destructive",
                )}
              >
                {variantNote.text}
              </span>
            )}
          </div>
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
          <>
            <ul className="flex flex-col gap-1.5">
              {usage.map((entry) => {
                const checked = picked.includes(entry.key);
                return (
                  <li key={entry.key}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-muted/60 px-4 py-2.5 text-sm">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => togglePick(entry.key)}
                        aria-label={`Chọn gỡ khỏi ${entry.name}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{entry.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {entry.collection} · vị trí {entry.position}
                        </span>
                      </span>
                      <StatusPill>{KIND_LABEL[entry.kind]}</StatusPill>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setPicked(picked.length === usage.length ? [] : usage.map((entry) => entry.key))
                }
              >
                {picked.length === usage.length ? "Bỏ chọn" : "Chọn tất cả"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={picked.length === 0 || detaching}
                onClick={detach}
                className="text-destructive hover:text-destructive"
              >
                <Unlink aria-hidden />
                {detaching ? "Đang gỡ…" : `Gỡ khỏi ${picked.length} nơi đã chọn`}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Gỡ chỉ bỏ liên kết, ảnh vẫn còn trong thư viện. Ảnh bìa phòng hoặc ảnh đại diện bài
              viết sẽ chuyển sang ảnh kế tiếp.
            </p>
          </>
        )}
        {usageNote && (
          <p
            role={usageNote.ok ? "status" : "alert"}
            className={cn("text-sm", usageNote.ok ? "text-muted-foreground" : "text-destructive")}
          >
            {usageNote.text}
          </p>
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
          {deleting ? "Đang chuyển…" : "Chuyển vào thùng rác"}
        </Button>
        {inUse && (
          <p className="text-xs text-muted-foreground">
            Ảnh đang được dùng, hãy gỡ khỏi phòng hoặc bài viết trước khi chuyển vào thùng rác.
          </p>
        )}
      </div>
    </div>
  );
}
