"use client";

import { Check, Ellipsis, Eye, Loader2, RotateCcw, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteMediaMany,
  emptyMediaTrash,
  generateMediaVariants,
  purgeMediaMany,
  restoreMediaMany,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { EmptyRows, StatusPill } from "@/features/admin/components/list-ui";
import { MediaBulkBar, type BulkMessage } from "@/features/admin/components/media-bulk-bar";
import { MediaDetailDrawer } from "@/features/admin/components/media-detail-drawer";
import { formatDateTime } from "@/features/admin/format";
import { useMediaFolders } from "@/features/admin/components/media-folders-context";
import {
  folderTrail,
  formatBytes,
  missingAlt,
  thumbUrl,
  VARIANT_BATCH,
} from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/app/admin/actions";
import type { MediaBulkResult, MediaListItem } from "@/types/admin";

/** Ảnh xoá được: không đang dùng và không đang được worker xử lý (khớp luật `DELETE /media/:id`) */
const deletable = (item: MediaListItem) => item.status !== "processing" && !item.isUsed;

/** Ảnh chọn được để thao tác hàng loạt: ảnh đang xử lý thì chưa làm gì được (ảnh đang dùng vẫn chọn để tạo kích thước, khi xoá backend sẽ bỏ qua) */
const selectable = (item: MediaListItem) => item.status !== "processing";

const REASON: Record<string, string> = {
  media_in_use: "đang dùng",
  media_processing: "đang xử lý",
  media_not_found: "không còn",
  media_files_missing: "file đã mất",
};

/** "Đã chuyển 6 ảnh vào thùng rác, bỏ qua 2 ảnh (1 đang dùng, 1 đang xử lý)" */
function summarize(result: MediaBulkResult, verb: string): BulkMessage {
  const base = `Đã ${verb} ${result.deleted.length} ảnh`;
  if (result.skipped.length === 0) return { text: `${base}.`, warn: false };
  const counts = new Map<string, number>();
  for (const skip of result.skipped) {
    const label = REASON[skip.code] ?? "lỗi";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const detail = [...counts].map(([label, n]) => `${n} ${label}`).join(", ");
  return { text: `${base}, bỏ qua ${result.skipped.length} ảnh (${detail}).`, warn: true };
}

/**
 * Lưới ảnh của thư viện: bấm một ảnh mở ngăn chi tiết (sửa thẻ SEO, xem nơi dùng, xoá một ảnh). Bật
 * "Chọn nhiều ảnh" để tích chọn rồi xoá hàng loạt.
 */
export function MediaGrid({
  items,
  empty,
  trash = false,
}: {
  items: MediaListItem[];
  empty: string;
  /** Đang xem thùng rác: luôn ở chế độ chọn, thao tác là khôi phục / xoá vĩnh viễn */
  trash?: boolean;
}) {
  const router = useRouter();
  const folders = useMediaFolders();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [message, setMessage] = useState<BulkMessage | null>(null);
  const [busy, startAction] = useTransition();
  const selecting = trash || chosen;
  const selected = items.find((item) => item.id === selectedId) ?? null;

  // Chỉ tính các ảnh còn trên trang (sau khi xoá, danh sách tải lại và ảnh đã xoá biến mất)
  const eligibleIds = items.filter((item) => trash || selectable(item)).map((item) => item.id);
  const pickedIds = picked.filter((id) => eligibleIds.includes(id));

  const toggle = (id: number) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );

  const act = (call: () => Promise<ActionResult<MediaBulkResult>>, verb: string) =>
    startAction(async () => {
      const result = await call();
      setMessage(result.ok ? summarize(result.data, verb) : { text: result.message, warn: true });
      setPicked([]);
    });

  /** Tạo kích thước theo thiết bị cho các ảnh đã chọn, từng nhóm nhỏ để mỗi yêu cầu không quá lâu */
  const makeVariants = () =>
    startAction(async () => {
      const targets = items.filter(
        (item) => pickedIds.includes(item.id) && item.status === "completed",
      );
      let created = 0;
      let already = 0;
      const failures: string[] = [];
      for (let i = 0; i < targets.length; i += VARIANT_BATCH) {
        setMessage({
          text: `Đang tạo kích thước… ${Math.min(i, targets.length)}/${targets.length} ảnh`,
          warn: false,
        });
        const result = await generateMediaVariants(
          targets.slice(i, i + VARIANT_BATCH).map((item) => item.id),
        );
        if (!result.ok) {
          failures.push(result.message);
          break;
        }
        for (const entry of result.data) {
          if (entry.error) failures.push(entry.error);
          else if (entry.created.length) created++;
          else already++;
        }
      }
      const parts = [`Đã tạo kích thước cho ${created} ảnh`];
      if (already) parts.push(`${already} ảnh đã đủ`);
      if (failures.length) parts.push(`${failures.length} ảnh lỗi (${failures[0]})`);
      setMessage({ text: parts.join(", ") + ".", warn: failures.length > 0 });
      setPicked([]);
      router.refresh();
    });

  const bar = (
    <MediaBulkBar
      trash={trash}
      selecting={selecting}
      count={pickedIds.length}
      eligible={eligibleIds.length}
      busy={busy}
      message={message}
      onStart={() => {
        setChosen(true);
        setMessage(null);
      }}
      onExit={() => {
        setChosen(false);
        setPicked([]);
      }}
      onSelectAll={() => setPicked(eligibleIds)}
      onClear={() => setPicked([])}
      onDelete={() =>
        trash
          ? act(() => purgeMediaMany(pickedIds), "xoá vĩnh viễn")
          : act(() => deleteMediaMany(pickedIds), "chuyển vào thùng rác")
      }
      onRestore={() => act(() => restoreMediaMany(pickedIds), "khôi phục")}
      onVariants={makeVariants}
      onEmpty={() => act(() => emptyMediaTrash(), "xoá vĩnh viễn")}
    />
  );

  if (items.length === 0) {
    return (
      <>
        {message && bar}
        <EmptyRows>{empty}</EmptyRows>
      </>
    );
  }

  return (
    <>
      {bar}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
        {items.map((item) => {
          const ready = item.status === "completed";
          const src = thumbUrl(item);
          const name = item.originalName ?? item.uuid;
          const checked = pickedIds.includes(item.id);
          const blocked = selecting && !trash && !selectable(item);
          return (
            <li key={item.id} className="relative">
              <Button
                type="button"
                variant="ghost"
                disabled={blocked}
                aria-pressed={selecting ? checked : undefined}
                onClick={() => {
                  if (selecting) {
                    toggle(item.id);
                    return;
                  }
                  setSelectedId(item.id);
                  setOpen(true);
                }}
                aria-label={
                  selecting
                    ? `${checked ? "Bỏ chọn" : "Chọn"} ảnh ${name}${blocked ? " (đang xử lý)" : ""}`
                    : `Xem chi tiết ảnh ${name}`
                }
                className={cn(
                  "h-auto w-full flex-col items-stretch gap-3 rounded-2xl p-2 text-left font-normal whitespace-normal hover:bg-muted/70",
                  checked && "bg-muted ring-2 ring-foreground",
                  blocked && "opacity-50",
                )}
              >
                <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-muted">
                  {src && (
                    <Image
                      src={src}
                      alt=""
                      fill
                      unoptimized
                      sizes="(min-width: 1536px) 14rem, (min-width: 1024px) 18vw, 45vw"
                      className={cn(
                        item.folder === "amenities" ? "object-contain p-4" : "object-cover",
                      )}
                    />
                  )}
                  {item.status === "processing" && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <Loader2 aria-hidden className="size-6 animate-spin text-foreground/70" />
                    </span>
                  )}
                  {!ready && (
                    <StatusPill
                      tone={item.status === "failed" ? "bad" : "warn"}
                      className="absolute bottom-2 left-2"
                    >
                      {item.status === "failed" ? "Lỗi" : "Đang xử lý"}
                    </StatusPill>
                  )}
                  {selecting && !blocked && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-2 left-2 flex size-6 items-center justify-center rounded-md border-2 bg-background",
                        checked && "border-foreground bg-foreground text-background",
                      )}
                    >
                      {checked && <Check className="size-4" strokeWidth={3} />}
                    </span>
                  )}
                  {selecting && !trash && item.isUsed && (
                    <StatusPill className="absolute right-2 bottom-2">Đang dùng</StatusPill>
                  )}
                </span>
                <span className="flex min-w-0 flex-col gap-1 px-1 pb-1">
                  <span className="truncate text-sm font-medium">{name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {folderTrail(item.folder, folders)}
                    {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                    {item.size > 0 && ready ? ` · ${formatBytes(item.size)}` : ""}
                    {item.deletedAt ? ` · xoá ${formatDateTime(item.deletedAt)}` : ""}
                  </span>
                  {!trash && ((!item.isUsed && ready) || missingAlt(item)) && (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {!item.isUsed && ready && <StatusPill>Chưa dùng</StatusPill>}
                      {missingAlt(item) && <StatusPill tone="warn">Thiếu alt</StatusPill>}
                    </span>
                  )}
                </span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Tuỳ chọn ảnh ${name}`}
                  className="absolute top-3.5 right-3.5 flex size-8 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Ellipsis aria-hidden className="size-5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className={cn(brandFont.className, "w-56 rounded-xl p-1.5")}
                >
                  <DropdownMenuItem
                    className="rounded-lg"
                    onSelect={() => {
                      setSelectedId(item.id);
                      setOpen(true);
                    }}
                  >
                    <Eye aria-hidden />
                    Xem chi tiết
                  </DropdownMenuItem>
                  {trash ? (
                    <>
                      <DropdownMenuItem
                        className="rounded-lg"
                        onSelect={() => act(() => restoreMediaMany([item.id]), "khôi phục")}
                      >
                        <RotateCcw aria-hidden />
                        Khôi phục
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        className="rounded-lg"
                        onSelect={() => {
                          if (window.confirm(`Xoá vĩnh viễn "${name}"? Không hoàn tác được.`)) {
                            act(() => purgeMediaMany([item.id]), "xoá vĩnh viễn");
                          }
                        }}
                      >
                        <Trash2 aria-hidden />
                        Xoá vĩnh viễn
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={!deletable(item)}
                      className="rounded-lg"
                      onSelect={() => act(() => deleteMediaMany([item.id]), "chuyển vào thùng rác")}
                    >
                      <Trash2 aria-hidden />
                      {deletable(item)
                        ? "Chuyển vào thùng rác"
                        : item.status === "processing"
                          ? "Đang xử lý, chưa xoá được"
                          : "Đang dùng, không xoá được"}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>

      <MediaDetailDrawer item={selected} open={open} onOpenChange={setOpen} />
    </>
  );
}
