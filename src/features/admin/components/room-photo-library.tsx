"use client";

import { Check, LoaderCircle, Search } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { brandFont } from "@/config/fonts";
import { folderOptions, thumbUrl } from "@/features/admin/media";
import { cn } from "@/lib/utils";
import type { MediaFolder, MediaListItem, MediaPage } from "@/types/admin";
import { SelectField } from "./form-fields";

const PAGE_SIZE = 24;
const SEARCH_DELAY_MS = 300;

/**
 * Hộp "Chọn từ thư viện": xem ảnh đã có trong thư viện (tìm theo tên / alt, lọc theo thư mục), chọn nhiều ảnh
 * (form phòng, sân) hoặc đúng một ảnh (`single`, vd ảnh danh mục). Ảnh đã được thêm hiện mờ, không chọn lại được;
 * ảnh đang xử lý hoặc lỗi không hiện vì chưa dùng được.
 */
export function RoomPhotoLibrary({
  open,
  onOpenChange,
  existingIds,
  onPick,
  roots,
  single = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Id ảnh đã có trong phòng / sân */
  existingIds: ReadonlySet<number>;
  onPick: (images: MediaListItem[]) => void;
  /** Chỉ cho chọn ảnh trong các thư mục gốc này (và thư mục con); đầu tiên là thư mục mở sẵn. Bỏ trống = mọi thư mục */
  roots?: readonly string[];
  /** Chọn đúng một ảnh (bấm ảnh khác thì đổi, bấm lại thì bỏ chọn) */
  single?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          brandFont.className,
          "flex max-h-[90dvh] flex-col gap-0 rounded-3xl p-0 sm:max-w-4xl",
        )}
      >
        {/* Chỉ dựng khi mở: mỗi lần mở là một phiên chọn mới (bộ lọc và ảnh đã chọn về trống) */}
        <LibraryBody
          existingIds={existingIds}
          roots={roots}
          single={single}
          onClose={() => onOpenChange(false)}
          onPick={onPick}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Kết quả một lần đọc danh sách, kèm khoá bộ lọc đã dùng để biết kết quả còn mới hay đã cũ */
type Loaded = { key: string; items: MediaListItem[]; total: number; error: string };

function LibraryBody({
  existingIds,
  onClose,
  onPick,
  roots,
  single,
}: {
  existingIds: ReadonlySet<number>;
  onClose: () => void;
  onPick: (images: MediaListItem[]) => void;
  roots?: readonly string[];
  single: boolean;
}) {
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [folder, setFolder] = useState(roots?.[0] ?? "");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [selected, setSelected] = useState<Map<number, MediaListItem>>(new Map());

  const key = `${q}\u0000${folder}\u0000${page}`;
  const loading = loaded?.key !== key;
  const items = loaded?.items ?? [];
  const total = loaded?.total ?? 0;
  const error = loaded?.error ?? "";

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/media/folders", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((data: MediaFolder[]) => !cancelled && setFolders(data))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Gõ tìm kiếm: chờ ngừng gõ rồi mới áp dụng
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (q) params.set("q", q);
    if (folder) params.set("folder", folder);
    fetch(`/api/admin/media?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as { message?: string } | null;
          throw new Error(data?.message || "Không tải được thư viện ảnh.");
        }
        return (await response.json()) as MediaPage;
      })
      .then((data) => {
        const usable = data.items.filter((item) => item.status === "completed");
        // Trang sau nối tiếp trang trước của cùng bộ lọc; đổi bộ lọc thì bắt đầu lại
        setLoaded((current) => ({
          key,
          items: page === 1 || !current ? usable : [...current.items, ...usable],
          total: data.total,
          error: "",
        }));
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({
          key,
          items: [],
          total: 0,
          error: cause instanceof Error ? cause.message : "Không tải được thư viện ảnh.",
        });
      });
    return () => controller.abort();
  }, [q, folder, page, key]);

  const toggle = (item: MediaListItem) =>
    setSelected((current) => {
      if (single) return current.has(item.id) ? new Map() : new Map([[item.id, item]]);
      const next = new Map(current);
      if (next.has(item.id)) next.delete(item.id);
      else next.set(item.id, item);
      return next;
    });

  const hasMore = page * PAGE_SIZE < total;
  const showItems = items.length > 0 && !error;

  return (
    <>
      <DialogHeader className="border-b px-6 py-5 text-left">
        <DialogTitle className="text-lg font-semibold">Chọn ảnh từ thư viện</DialogTitle>
        <DialogDescription>
          {single
            ? "Chọn một ảnh đã tải lên trước đó. Chưa có ảnh? Tải lên ở mục Thư viện ảnh."
            : "Chọn một hoặc nhiều ảnh đã tải lên trước đó. Ảnh được thêm vào cuối danh sách ảnh."}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-3 px-6 pt-5 sm:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
            placeholder="Tìm theo tên, mô tả (alt), tiêu đề"
            aria-label="Tìm ảnh"
            className="h-12 rounded-xl pl-12 text-base"
          />
        </div>
        <SelectField
          label="Thư mục"
          value={folder}
          onChange={(value) => {
            setFolder(value);
            setPage(1);
          }}
          options={folderOptions(
            roots
              ? folders.filter((item) =>
                  roots.some((root) => item.path === root || item.path.startsWith(`${root}/`)),
                )
              : folders,
          )}
          placeholder={roots ? "Chọn thư mục" : "Tất cả thư mục"}
          clearLabel={roots ? undefined : "Tất cả thư mục"}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {error && (
          <p role="alert" className="py-10 text-center text-destructive">
            {error}
          </p>
        )}
        {!error && !loading && items.length === 0 && (
          <p className="py-10 text-center text-muted-foreground">
            {q || folder ? "Không có ảnh nào khớp bộ lọc." : "Thư viện chưa có ảnh nào."}
          </p>
        )}
        {showItems && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {items.map((item) => {
              const added = existingIds.has(item.id);
              const checked = selected.has(item.id);
              const src = thumbUrl(item);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={added}
                    aria-pressed={checked}
                    onClick={() => toggle(item)}
                    className={cn(
                      "relative block aspect-square w-full overflow-hidden rounded-2xl bg-muted text-left outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      checked && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                      added && "cursor-not-allowed",
                    )}
                  >
                    {src && (
                      <Image
                        src={src}
                        alt={item.altText || item.originalName || `Ảnh ${item.id}`}
                        fill
                        unoptimized
                        sizes="(min-width: 640px) 200px, 50vw"
                        className={cn("object-cover", added && "opacity-40")}
                      />
                    )}
                    {added ? (
                      <span className="absolute top-2 left-2 rounded-full bg-background px-2.5 py-0.5 text-xs font-medium shadow-sm">
                        Đã thêm
                      </span>
                    ) : (
                      <span
                        aria-hidden
                        className={cn(
                          "absolute top-2 right-2 flex size-6 items-center justify-center rounded-md border-2 bg-background",
                          checked && "border-foreground bg-foreground text-background",
                        )}
                      >
                        {checked && <Check className="size-4" strokeWidth={3} />}
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/60 to-transparent px-3 pt-6 pb-2 text-xs font-medium text-white">
                      {item.originalName ?? item.title ?? `Ảnh ${item.id}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {loading && (
          <p
            role="status"
            className="flex items-center justify-center gap-2 py-6 text-muted-foreground"
          >
            <LoaderCircle aria-hidden className="size-5 animate-spin" />
            Đang tải ảnh...
          </p>
        )}
        {!loading && hasMore && !error && (
          <div className="flex justify-center pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPage((current) => current + 1)}
              className="h-11 rounded-xl px-6"
            >
              Xem thêm ảnh
            </Button>
          </div>
        )}
      </div>

      <DialogFooter className="items-center border-t px-6 py-4 sm:justify-between">
        <span aria-live="polite" className="text-sm text-muted-foreground">
          {selected.size > 0 ? `Đã chọn ${selected.size} ảnh` : `${total} ảnh trong thư viện`}
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-12 rounded-xl px-5 text-base"
          >
            Huỷ
          </Button>
          <Button
            type="button"
            disabled={selected.size === 0}
            onClick={() => {
              onPick([...selected.values()]);
              onClose();
            }}
            className="h-12 rounded-xl px-6 text-base"
          >
            {single ? "Chọn ảnh này" : selected.size > 0 ? `Thêm ${selected.size} ảnh` : "Thêm ảnh"}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
