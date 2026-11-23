"use client";

import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/features/admin/components/form-fields";
import { ProgressBar, StatusPill, type PillTone } from "@/features/admin/components/list-ui";
import {
  ACCEPT_TYPES,
  folderLabel,
  formatBytes,
  MAX_UPLOAD_MB,
  MEDIA_FOLDERS,
  type MediaFolder,
} from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaImage } from "@/types/admin";

/** Số ảnh gửi lên cùng lúc, để không nghẽn mạng và máy chủ */
const CONCURRENCY = 3;
const MAX_FILES_PER_PICK = 20;
const POLL_MS = 1500;
const POLL_LIMIT = 80;

type UploadStatus = "queued" | "uploading" | "processing" | "completed" | "failed";

type Upload = {
  key: number;
  name: string;
  size: number;
  folder: MediaFolder;
  status: UploadStatus;
  error?: string;
};

const STATUS_LABEL: Record<UploadStatus, { label: string; tone: PillTone; progress: number }> = {
  queued: { label: "Đang chờ", tone: "neutral", progress: 0.05 },
  uploading: { label: "Đang tải lên", tone: "warn", progress: 0.3 },
  processing: { label: "Đang xử lý", tone: "warn", progress: 0.7 },
  completed: { label: "Hoàn tất", tone: "good", progress: 1 },
  failed: { label: "Lỗi", tone: "bad", progress: 1 },
};

let nextKey = 1;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readMessage(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof data?.message === "string" ? data.message : fallback;
}

/**
 * Khu tải ảnh lên thư viện: kéo thả hoặc chọn ảnh, chọn thư mục đích. Mỗi ảnh gửi lên `/api/admin/media`
 * (backend nhận ngay rồi worker nén WebP 3 cỡ), tối đa 3 ảnh cùng lúc, hỏi trạng thái tới khi xong rồi
 * làm mới danh sách.
 */
export function MediaUploadZone() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const queue = useRef<{ key: number; file: File; folder: MediaFolder }[]>([]);
  const active = useRef(0);
  const alive = useRef(true);
  const [folder, setFolder] = useState<MediaFolder>("other");
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const patch = (key: number, changes: Partial<Upload>) =>
    setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  async function poll(key: number, id: number) {
    for (let i = 0; i < POLL_LIMIT && alive.current; i++) {
      await sleep(POLL_MS);
      const response = await fetch(`/api/admin/media/${id}`, { cache: "no-store" }).catch(
        () => null,
      );
      if (!response?.ok) continue;
      const image = (await response.json()) as MediaImage;
      if (image.status === "completed") {
        patch(key, { status: "completed" });
        router.refresh();
        return;
      }
      if (image.status === "failed") {
        patch(key, { status: "failed", error: image.errorMessage ?? "Xử lý ảnh lỗi." });
        router.refresh();
        return;
      }
    }
    if (alive.current) patch(key, { status: "failed", error: "Xử lý ảnh quá lâu, hãy thử lại." });
  }

  async function upload(key: number, file: File, target: MediaFolder) {
    patch(key, { status: "uploading" });
    const body = new FormData();
    body.append("folder", target);
    body.append("file", file);
    try {
      const response = await fetch("/api/admin/media", { method: "POST", body });
      if (!response.ok) {
        patch(key, {
          status: "failed",
          error: await readMessage(response, "Không tải được ảnh lên."),
        });
        return;
      }
      const image = (await response.json()) as MediaImage;
      router.refresh();
      if (image.status === "completed") patch(key, { status: "completed" });
      else {
        patch(key, { status: "processing" });
        await poll(key, image.id);
      }
    } catch {
      patch(key, { status: "failed", error: "Mất kết nối, vui lòng thử lại." });
    }
  }

  /** Chạy tối đa CONCURRENCY lượt tải; xong lượt nào thì lấy ảnh kế tiếp trong hàng đợi */
  function pump() {
    while (active.current < CONCURRENCY && queue.current.length > 0) {
      const next = queue.current.shift();
      if (!next) break;
      active.current++;
      void upload(next.key, next.file, next.folder).finally(() => {
        active.current--;
        pump();
      });
    }
  }

  function add(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    const images = list.filter((file) => ACCEPT_TYPES.includes(file.type));
    const small = images.filter((file) => file.size <= MAX_UPLOAD_MB * 1024 * 1024);
    const accepted = small.slice(0, MAX_FILES_PER_PICK);
    const skipped = [
      list.length > images.length &&
        `${list.length - images.length} tệp không phải ảnh JPG, PNG, WebP, AVIF`,
      images.length > small.length && `${images.length - small.length} ảnh quá ${MAX_UPLOAD_MB} MB`,
      small.length > accepted.length &&
        `${small.length - accepted.length} ảnh vượt quá ${MAX_FILES_PER_PICK} ảnh mỗi lần`,
    ].filter(Boolean);
    setNotice(skipped.length ? `Đã bỏ qua ${skipped.join("; ")}.` : "");
    if (accepted.length === 0) return;

    const created = accepted.map((file) => ({ key: nextKey++, file, folder }));
    setUploads((current) => [
      ...created
        .map(({ key, file }): Upload => ({
          key,
          name: file.name,
          size: file.size,
          folder,
          status: "queued",
        }))
        .reverse(),
      ...current,
    ]);
    queue.current.push(...created);
    pump();
  }

  return (
    <section aria-label="Tải ảnh lên" className="rounded-3xl bg-background p-4 md:p-5">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-stretch">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            add(event.dataTransfer.files);
          }}
          className={cn(
            "flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-muted/50 p-6 text-center transition-colors",
            dragging && "border-primary bg-primary/5",
          )}
        >
          <ImagePlus aria-hidden className="size-9 text-muted-foreground" strokeWidth={1.5} />
          <p className="text-sm text-muted-foreground">Kéo thả ảnh vào đây, hoặc</p>
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
            Chọn ảnh
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_TYPES.join(",")}
            multiple
            hidden
            onChange={(event) => {
              add(event.target.files);
              event.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-col gap-3">
          <SelectField
            label="Thư mục đích"
            value={folder}
            onChange={(value) => setFolder(value as MediaFolder)}
            options={MEDIA_FOLDERS.map((item) => ({ value: item.key, label: item.label }))}
            hint="Chọn Khác nếu ảnh dùng cho nơi chưa có thư mục riêng."
          />
          <p className="text-xs text-pretty text-muted-foreground">
            JPG, PNG, WebP, AVIF, tối đa {MAX_UPLOAD_MB} MB, tối đa {CONCURRENCY} ảnh tải cùng lúc.
            Hệ thống tự nén WebP, tạo 3 cỡ (1200, 768, 400px) và xoá thông tin vị trí (EXIF).
          </p>
        </div>
      </div>

      {notice && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {notice}
        </p>
      )}

      {uploads.length > 0 && (
        <ul aria-label="Ảnh vừa tải lên" className="mt-4 flex flex-col gap-1.5">
          {uploads.map((upload) => {
            const state = STATUS_LABEL[upload.status];
            return (
              <li
                key={upload.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 md:grid-cols-[minmax(0,1fr)_6rem_8rem]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{upload.name}</span>
                  <span
                    className={cn(
                      "block truncate text-xs",
                      upload.error ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {upload.error ?? `${folderLabel(upload.folder)} · ${formatBytes(upload.size)}`}
                  </span>
                </span>
                <ProgressBar value={state.progress} className="hidden w-24 md:block" />
                <StatusPill tone={state.tone} className="justify-self-end">
                  {state.label}
                </StatusPill>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
