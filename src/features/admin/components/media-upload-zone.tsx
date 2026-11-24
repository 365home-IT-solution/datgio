"use client";

import { FolderUp, ImagePlus, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ensureMediaFolderChain } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { SelectField } from "@/features/admin/components/form-fields";
import { useMediaFolders } from "@/features/admin/components/media-folders-context";
import { ProgressBar, StatusPill, type PillTone } from "@/features/admin/components/list-ui";
import {
  ACCEPT_TYPES,
  DEFAULT_FOLDER,
  dirToFolderName,
  folderOptions,
  folderTrail,
  formatBytes,
  MAX_UPLOAD_MB,
} from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaImage } from "@/types/admin";

/** Số ảnh gửi lên cùng lúc, để không nghẽn mạng và máy chủ */
const CONCURRENCY = 3;
const MAX_FILES_PER_PICK = 20;
/** Tải cả thư mục: tối đa số ảnh một lần (làm tiếp lần sau nếu còn) và số cấp thư mục của cây */
const MAX_FILES_PER_FOLDER_PICK = 200;
const MAX_FOLDER_DEPTH = 6;

/** Tệp kèm chuỗi thư mục chứa nó trên máy (rỗng = tệp lẻ, không nằm trong thư mục) */
type PickedFile = { file: File; dirs: string[] };

/** Đọc đệ quy một mục kéo thả (tệp hoặc thư mục) thành danh sách tệp kèm chuỗi thư mục */
async function walkEntry(entry: FileSystemEntry, dirs: string[], out: PickedFile[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({ file, dirs });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries trả từng đợt (tối đa ~100 mục); đọc tới khi hết
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (batch.length === 0) break;
      for (const child of batch) await walkEntry(child, [...dirs, entry.name], out);
    }
  }
}
// Hỏi trạng thái thưa dần (ảnh giữ nguyên file nên thường xong ngay lượt đầu)
const POLL_DELAYS = [700, 1000, 1500, 2000, 3000];
// Gộp các lần làm mới danh sách: mỗi lần làm mới là cả một loạt request tới máy chủ
const REFRESH_MS = 3000;
// Giãn cách giữa hai lượt bắt đầu tải, và số lần tự thử lại khi máy chủ báo 429 (giới hạn tốc độ)
const START_GAP_MS = 250;
const MAX_RETRIES = 6;
const POLL_LIMIT = 80;

type UploadStatus = "queued" | "uploading" | "processing" | "completed" | "failed";

type Upload = {
  key: number;
  name: string;
  size: number;
  folder: string;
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
 * (backend nhận ngay rồi worker lưu GIỮ NGUYÊN file gốc, không nén), tối đa 3 ảnh cùng lúc, hỏi trạng thái tới khi xong rồi
 * làm mới danh sách.
 */
export function MediaUploadZone({ defaultFolder }: { defaultFolder?: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);
  const folders = useMediaFolders();
  const queue = useRef<{ key: number; file: File; folder: string }[]>([]);
  const active = useRef(0);
  const alive = useRef(true);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Máy chủ báo giới hạn tốc độ thì mọi lượt tải tạm dừng tới mốc này
  const pausedUntil = useRef(0);
  const nextStart = useRef(0);
  // Thư mục đích mặc định là thư mục đang mở; người dùng chọn tay thì giữ lựa chọn cho tới khi mở thư mục khác
  const [chosen, setChosen] = useState<string | null>(null);
  const [seenDefault, setSeenDefault] = useState(defaultFolder);
  if (seenDefault !== defaultFolder) {
    setSeenDefault(defaultFolder);
    setChosen(null);
  }
  const folder = chosen ?? defaultFolder ?? DEFAULT_FOLDER;
  const setFolder = setChosen;
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, []);

  const patch = (key: number, changes: Partial<Upload>) =>
    setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  /** Làm mới danh sách nhưng gộp lại: nhiều ảnh xong liên tiếp chỉ làm mới một lần mỗi ${REFRESH_MS / 1000} giây */
  function scheduleRefresh() {
    if (refreshTimer.current) return;
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      if (alive.current) router.refresh();
    }, REFRESH_MS);
  }

  /** Thời gian chờ (ms) khi bị giới hạn tốc độ: theo Retry-After của máy chủ nếu có, không thì tăng dần 2s, 4s, 8s... */
  function retryDelay(response: Response, attempt: number) {
    const header = Number(response.headers.get("retry-after"));
    if (Number.isFinite(header) && header > 0) return Math.min(header, 60) * 1000;
    return Math.min(2000 * 2 ** attempt, 30_000);
  }

  /** Chờ tới lượt: giãn cách giữa các lượt bắt đầu và đợi hết thời gian tạm dừng do bị giới hạn tốc độ */
  async function waitForSlot() {
    for (;;) {
      const wait = Math.max(pausedUntil.current, nextStart.current) - Date.now();
      if (wait <= 0) break;
      await sleep(wait);
    }
    nextStart.current = Date.now() + START_GAP_MS;
  }

  async function poll(key: number, id: number) {
    for (let i = 0; i < POLL_LIMIT && alive.current; i++) {
      await sleep(POLL_DELAYS[Math.min(i, POLL_DELAYS.length - 1)]);
      const response = await fetch(`/api/admin/media/${id}`, { cache: "no-store" }).catch(
        () => null,
      );
      if (response?.status === 429) {
        await sleep(retryDelay(response, 0));
        continue;
      }
      if (!response?.ok) continue;
      const image = (await response.json()) as MediaImage;
      if (image.status === "completed") {
        patch(key, { status: "completed" });
        scheduleRefresh();
        return;
      }
      if (image.status === "failed") {
        patch(key, { status: "failed", error: image.errorMessage ?? "Xử lý ảnh lỗi." });
        scheduleRefresh();
        return;
      }
    }
    if (alive.current) patch(key, { status: "failed", error: "Xử lý ảnh quá lâu, hãy thử lại." });
  }

  async function upload(key: number, file: File, target: string) {
    patch(key, { status: "uploading" });
    for (let attempt = 0; ; attempt++) {
      await waitForSlot();
      const body = new FormData();
      body.append("folder", target);
      body.append("file", file);
      let response: Response;
      try {
        response = await fetch("/api/admin/media", { method: "POST", body });
      } catch {
        patch(key, { status: "failed", error: "Mất kết nối, vui lòng thử lại." });
        return;
      }
      // 429 / 503: máy chủ (hoặc Nginx) đang giới hạn tốc độ. Cả hàng đợi tạm dừng rồi tự thử lại, không cần làm gì
      if (response.status === 429 || response.status === 503) {
        if (attempt >= MAX_RETRIES) {
          patch(key, {
            status: "failed",
            error: "Máy chủ đang giới hạn tốc độ, hãy thử lại sau ít phút.",
          });
          return;
        }
        pausedUntil.current = Math.max(
          pausedUntil.current,
          Date.now() + retryDelay(response, attempt),
        );
        patch(key, { status: "queued" });
        setNotice(
          "Máy chủ đang giới hạn tốc độ: các ảnh còn lại tự chờ rồi tải tiếp, bạn không cần làm gì.",
        );
        continue;
      }
      if (!response.ok) {
        patch(key, {
          status: "failed",
          error: await readMessage(response, "Không tải được ảnh lên."),
        });
        return;
      }
      setNotice((current) => (current.startsWith("Máy chủ đang giới hạn") ? "" : current));
      const image = (await response.json()) as MediaImage;
      scheduleRefresh();
      if (image.status === "completed") patch(key, { status: "completed" });
      else {
        patch(key, { status: "processing" });
        await poll(key, image.id);
      }
      return;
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

  /** Đưa các ảnh (kèm thư mục đích của từng ảnh) vào danh sách và hàng đợi tải */
  function enqueue(entries: { file: File; folder: string }[]) {
    const created = entries.map(({ file, folder: target }) => ({
      key: nextKey++,
      file,
      folder: target,
    }));
    setUploads((current) => [
      ...created
        .map(({ key, file, folder: target }): Upload => ({
          key,
          name: file.name,
          size: file.size,
          folder: target,
          status: "queued",
        }))
        .reverse(),
      ...current,
    ]);
    queue.current.push(...created);
    pump();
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
    enqueue(accepted.map((file) => ({ file, folder })));
  }

  /**
   * Tải cả thư mục từ máy: mỗi thư mục con trên máy thành một thư mục ảnh (cha → con) nằm dưới "Thư mục đích" đang
   * chọn, ảnh vào đúng thư mục của nó. Chỉ nhận ảnh hợp lệ; cây sâu quá 6 cấp thì phần sâu hơn gộp vào cấp cuối.
   */
  async function addFolder(picked: PickedFile[]) {
    const images = picked.filter(({ file }) => ACCEPT_TYPES.includes(file.type));
    const small = images.filter(({ file }) => file.size <= MAX_UPLOAD_MB * 1024 * 1024);
    const accepted = small.slice(0, MAX_FILES_PER_FOLDER_PICK);
    const notes = [
      picked.length > images.length &&
        `${picked.length - images.length} tệp không phải ảnh JPG, PNG, WebP, AVIF`,
      images.length > small.length && `${images.length - small.length} ảnh quá ${MAX_UPLOAD_MB} MB`,
      small.length > accepted.length &&
        `${small.length - accepted.length} ảnh vượt quá ${MAX_FILES_PER_FOLDER_PICK} ảnh mỗi lần (tải tiếp lần sau)`,
    ].filter(Boolean) as string[];
    if (accepted.length === 0) {
      setNotice(
        notes.length ? `Đã bỏ qua ${notes.join("; ")}.` : "Thư mục không có ảnh nào để tải.",
      );
      return;
    }

    const parent = folders.find((item) => item.path === folder);
    const room = Math.max(0, MAX_FOLDER_DEPTH - (parent?.depth ?? 0));
    // Gom ảnh theo chuỗi thư mục (đã cắt cho vừa số cấp còn lại)
    const groups = new Map<string, { names: string[]; files: File[] }>();
    let flattened = 0;
    for (const { file, dirs } of accepted) {
      if (dirs.length > room) flattened++;
      const names = dirs.slice(0, room).map(dirToFolderName);
      const key = names.join("\u0000");
      const group = groups.get(key) ?? { names, files: [] };
      group.files.push(file);
      groups.set(key, group);
    }

    setPreparing(true);
    setNotice("");
    let created = 0;
    let failed = 0;
    const ready: { file: File; folder: string }[] = [];
    try {
      for (const { names, files } of groups.values()) {
        if (names.length === 0) {
          ready.push(...files.map((file) => ({ file, folder })));
          continue;
        }
        const result = await ensureMediaFolderChain(parent?.id ?? null, names);
        if (!result.ok) {
          failed += files.length;
          notes.push(`${files.length} ảnh trong "${names.join(" › ")}": ${result.message}`);
          continue;
        }
        created += result.data.created;
        ready.push(...files.map((file) => ({ file, folder: result.data.path })));
      }
    } finally {
      setPreparing(false);
    }
    if (flattened > 0) {
      notes.push(
        `${flattened} ảnh ở thư mục sâu quá ${MAX_FOLDER_DEPTH} cấp được gộp vào cấp cuối`,
      );
    }
    setNotice(
      [
        `Đã tạo ${created} thư mục mới, xếp ${ready.length} ảnh vào hàng đợi tải${failed ? `, lỗi ${failed} ảnh` : ""}.`,
        notes.length ? `Lưu ý: ${notes.join("; ")}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
    // Thư mục mới hiện ngay trong lưới thư mục; ảnh làm mới tiếp khi từng ảnh xử lý xong
    router.refresh();
    if (ready.length > 0) enqueue(ready);
  }

  /** Thả vào khu tải lên: có thư mục thì đọc cả cây, không thì xử lý như tệp lẻ */
  async function onDropItems(data: DataTransfer) {
    const entries = Array.from(data.items ?? [])
      .map((item) => item.webkitGetAsEntry?.() ?? null)
      .filter((entry): entry is FileSystemEntry => entry !== null);
    if (!entries.some((entry) => entry.isDirectory)) return add(data.files);
    const picked: PickedFile[] = [];
    setPreparing(true);
    try {
      for (const entry of entries) await walkEntry(entry, [], picked);
    } catch {
      setNotice("Không đọc được thư mục vừa thả. Thử dùng nút Chọn thư mục.");
      return;
    } finally {
      setPreparing(false);
    }
    await addFolder(picked);
  }

  const total = uploads.length;
  const finished = uploads.filter(
    (item) => item.status === "completed" || item.status === "failed",
  ).length;
  const busy = preparing || finished < total;

  return (
    // Trạng thái hàng đợi nằm ở component này nên đóng hộp thoại vẫn tải tiếp; nút hiện tiến độ
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" className="rounded-full">
          {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <ImagePlus aria-hidden />}
          {preparing
            ? "Đang tạo thư mục..."
            : busy
              ? `Đang tải ${finished}/${total}`
              : "Tải ảnh lên"}
        </Button>
      </DialogTrigger>
      <DialogContent
        className={cn(brandFont.className, "max-h-[90vh] overflow-y-auto rounded-3xl sm:max-w-3xl")}
      >
        <DialogHeader className="text-left">
          <DialogTitle className="text-lg font-semibold">Tải ảnh lên</DialogTitle>
          <DialogDescription>
            Chọn ảnh hoặc cả thư mục từ máy. Đóng hộp thoại thì ảnh vẫn tiếp tục tải.
          </DialogDescription>
        </DialogHeader>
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
              void onDropItems(event.dataTransfer);
            }}
            className={cn(
              "flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-muted/50 p-4 text-center transition-colors",
              dragging && "border-primary bg-primary/5",
            )}
          >
            <ImagePlus aria-hidden className="size-9 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">
              Kéo thả ảnh hoặc cả thư mục vào đây, hoặc
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                Chọn ảnh
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={preparing}
                onClick={() => dirInputRef.current?.click()}
              >
                <FolderUp aria-hidden />
                {preparing ? "Đang tạo thư mục..." : "Chọn thư mục"}
              </Button>
            </div>
            <input
              ref={dirInputRef}
              type="file"
              multiple
              hidden
              // webkitdirectory chưa có trong kiểu của React: chọn cả thư mục, mỗi tệp có webkitRelativePath
              {...({ webkitdirectory: "" } as object)}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                void addFolder(
                  files.map((file) => {
                    const parts = file.webkitRelativePath.split("/");
                    return { file, dirs: parts.slice(0, -1) };
                  }),
                );
              }}
            />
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
              onChange={setFolder}
              options={folderOptions(folders)}
              hint="Mặc định là thư mục đang mở."
            />
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Lưu ý khi tải ảnh</summary>
              <p className="mt-1 text-xs text-pretty text-muted-foreground">
                JPG, PNG, WebP, AVIF, tối đa {MAX_UPLOAD_MB} MB, tối đa {CONCURRENCY} ảnh tải cùng
                lúc. Ảnh được giữ nguyên file gốc (không nén, không đổi định dạng); ảnh chụp từ điện
                thoại còn thông tin vị trí (EXIF). Tải cả thư mục: thư mục con trên máy thành thư
                mục con trong thư viện, nằm dưới &ldquo;Thư mục đích&rdquo; (tối đa 6 cấp,{" "}
                {MAX_FILES_PER_FOLDER_PICK} ảnh mỗi lần).
              </p>
            </details>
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
                      {upload.error ??
                        `${folderTrail(upload.folder, folders)} · ${formatBytes(upload.size)}`}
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
      </DialogContent>
    </Dialog>
  );
}
