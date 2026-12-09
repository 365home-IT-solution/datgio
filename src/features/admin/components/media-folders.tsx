"use client";

import { Ellipsis, FolderOpen, FolderPlus, ListChecks, Lock, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { createMediaFolder, deleteMediaFolders } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandFont } from "@/config/fonts";
import { SelectField, TextField } from "@/features/admin/components/form-fields";
import { cn } from "@/lib/utils";
import type { MediaFolder } from "@/types/admin";

/** Tối đa 6 cấp: thư mục cấp 6 không còn tạo được thư mục con */
const MAX_DEPTH = 6;
const ROOT = "root";

/**
 * Khu thư mục của thư viện ảnh, duyệt như Google Drive: chỉ hiện các thư mục nằm ngay trong thư mục đang mở
 * (`currentId`, rỗng = gốc); bấm một thư mục để đi vào trong. Mỗi thư mục có menu ba chấm (mở, xoá). Tạo thư mục
 * mới mặc định nằm trong thư mục đang mở; chọn nhiều thư mục để xoá cùng lúc. Thư mục hệ thống có sẵn không xoá
 * được; thư mục còn ảnh hoặc còn thư mục con bị bỏ qua kèm lý do.
 */
export function MediaFolders({
  folders,
  hrefs,
  currentId,
}: {
  /** Cả cây thư mục (cha trước con) */
  folders: MediaFolder[];
  /** Liên kết đi vào từng thư mục (theo đường dẫn) */
  hrefs: Record<string, string>;
  currentId: number | null;
}) {
  const [pending, start] = useTransition();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  // Các thư mục đang chờ xác nhận xoá (một thư mục từ menu ba chấm, hoặc nhiều thư mục đã chọn)
  const [confirmIds, setConfirmIds] = useState<number[] | null>(null);
  const [name, setName] = useState("");
  const [parent, setParent] = useState(ROOT);
  const [error, setError] = useState("");
  const [message, setMessage] = useState<{ text: string; warn: boolean } | null>(null);

  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const current = currentId === null ? null : (byId.get(currentId) ?? null);
  const shown = folders.filter((folder) => folder.parentId === currentId);
  const confirmFolders = (confirmIds ?? []).flatMap((id) => byId.get(id) ?? []);
  // Thư mục cấp 3 không có con: tạo mới thì đặt ở thư mục cha của nó
  const defaultParent = !current
    ? ROOT
    : current.depth < MAX_DEPTH
      ? String(current.id)
      : current.parentId === null
        ? ROOT
        : String(current.parentId);

  const exitSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };

  const toggle = (id: number) =>
    setSelected((ids) => (ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]));

  const submitCreate = () =>
    start(async () => {
      setError("");
      const result = await createMediaFolder(name, parent === ROOT ? null : Number(parent));
      if (!result.ok) return setError(result.message);
      setCreating(false);
      setName("");
      setMessage({
        text: `Đã tạo thư mục "${result.data.label}" (/${result.data.path}).`,
        warn: false,
      });
    });

  const submitDelete = () =>
    start(async () => {
      const ids = confirmIds ?? [];
      const result = await deleteMediaFolders(ids);
      setConfirmIds(null);
      if (!result.ok) return setMessage({ text: result.message, warn: true });
      const { deleted, skipped } = result.data;
      const reasons = skipped
        .map((item) => `${byId.get(item.id)?.label ?? `#${item.id}`}: ${item.message}`)
        .join(" ");
      setMessage({
        text: `${deleted.length > 0 ? `Đã xoá ${deleted.length} thư mục.` : "Không xoá được thư mục nào."}${reasons ? ` Bỏ qua: ${reasons}` : ""}`,
        warn: skipped.length > 0,
      });
      setSelected([]);
      if (skipped.length === 0) setSelecting(false);
    });

  const parentOptions = [
    { value: ROOT, label: "Không có (thư mục gốc)" },
    ...folders
      .filter((folder) => folder.depth < MAX_DEPTH)
      .map((folder) => ({
        value: String(folder.id),
        label: `${"– ".repeat(folder.depth - 1)}${folder.label}`,
      })),
  ];

  return (
    <section aria-label="Thư mục ảnh" className="rounded-3xl bg-background p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            {current ? `Thư mục trong ${current.label}` : "Thư mục"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Bấm một thư mục để mở, như Google Drive. Đường dẫn thư mục nằm trong URL ảnh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selecting ? (
            <>
              <span className="text-sm text-muted-foreground">Đã chọn {selected.length}</span>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="rounded-full"
                disabled={selected.length === 0 || pending}
                onClick={() => setConfirmIds(selected)}
              >
                <Trash2 aria-hidden />
                Xoá thư mục đã chọn
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={exitSelecting}
              >
                <X aria-hidden />
                Thoát
              </Button>
            </>
          ) : (
            <>
              {shown.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    setMessage(null);
                    setSelecting(true);
                  }}
                >
                  <ListChecks aria-hidden />
                  Chọn nhiều
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setError("");
                  setName("");
                  setParent(defaultParent);
                  setCreating(true);
                }}
              >
                <FolderPlus aria-hidden />
                Tạo thư mục
              </Button>
            </>
          )}
        </div>
      </div>

      {message && (
        <p
          role="status"
          className={cn(
            "mt-3 text-sm",
            message.warn ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {message.text}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">
          Thư mục này chưa có thư mục con. Bấm &ldquo;Tạo thư mục&rdquo; để sắp xếp ảnh.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((folder) => {
            const checked = selected.includes(folder.id);
            return (
              <li key={folder.id} className="relative">
                <Link
                  prefetch={false}
                  href={hrefs[folder.path] ?? "#"}
                  aria-label={`${folder.label}, ${folder.totalCount} ảnh`}
                  onClick={(event) => {
                    if (!selecting) return;
                    event.preventDefault();
                    if (!folder.system) toggle(folder.id);
                  }}
                  className={cn(
                    "flex h-full flex-col items-center gap-1 rounded-2xl border-2 border-transparent bg-muted/50 p-3 text-center transition-colors hover:bg-muted",
                    checked && "border-primary bg-primary/5",
                    selecting && folder.system && "opacity-60",
                  )}
                >
                  <Image
                    src="/icons/folder.webp"
                    alt=""
                    width={96}
                    height={64}
                    className="h-16 w-24 object-contain"
                  />
                  <span className="line-clamp-2 text-sm font-medium">{folder.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {folder.totalCount} ảnh
                    {folder.trashCount > 0 && ` · ${folder.trashCount} trong thùng rác`}
                  </span>
                  {folder.childCount > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {folder.childCount} thư mục con
                    </span>
                  )}
                </Link>
                {selecting ? (
                  folder.system ? (
                    <span
                      title="Thư mục hệ thống, không xoá được"
                      className="absolute top-2 left-2 flex size-6 items-center justify-center rounded-full bg-background text-muted-foreground"
                    >
                      <Lock aria-label="Thư mục hệ thống, không xoá được" className="size-3.5" />
                    </span>
                  ) : (
                    <Checkbox
                      checked={checked}
                      aria-label={`Chọn thư mục ${folder.label}`}
                      onCheckedChange={() => toggle(folder.id)}
                      className="absolute top-2 left-2 size-6 bg-background"
                    />
                  )
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`Tuỳ chọn thư mục ${folder.label}`}
                      className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Ellipsis aria-hidden className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className={cn(brandFont.className, "w-56 rounded-xl p-1.5")}
                    >
                      <DropdownMenuItem asChild className="rounded-lg">
                        <Link prefetch={false} href={hrefs[folder.path] ?? "#"}>
                          <FolderOpen aria-hidden />
                          Mở thư mục
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={folder.system}
                        onSelect={() => setConfirmIds([folder.id])}
                        className="rounded-lg"
                      >
                        <Trash2 aria-hidden />
                        {folder.system ? "Thư mục hệ thống, không xoá được" : "Xoá thư mục"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className={cn(brandFont.className, "sm:max-w-md")}>
          <DialogHeader>
            <DialogTitle>Tạo thư mục</DialogTitle>
            <DialogDescription>
              Tên có dấu tuỳ ý; đường dẫn trong URL ảnh tự sinh không dấu, ví dụ &quot;Phòng
              Deluxe&quot; thành phong-deluxe.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <TextField
              label="Tên thư mục"
              value={name}
              onChange={setName}
              maxLength={60}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Enter" && name.trim() && !pending) submitCreate();
              }}
            />
            <SelectField
              label="Nằm trong"
              value={parent}
              onChange={setParent}
              options={parentOptions}
              hint="Thư mục lồng tối đa 6 cấp."
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreating(false)}>
              Huỷ
            </Button>
            <Button type="button" disabled={!name.trim() || pending} onClick={submitCreate}>
              {pending ? "Đang tạo..." : "Tạo thư mục"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmIds !== null} onOpenChange={(open) => !open && setConfirmIds(null)}>
        <DialogContent className={cn(brandFont.className, "sm:max-w-md")}>
          <DialogHeader>
            <DialogTitle>Xoá {confirmFolders.length} thư mục?</DialogTitle>
            <DialogDescription>
              Chỉ xoá được thư mục rỗng và không còn thư mục con; thư mục còn ảnh (kể cả trong thùng
              rác) hoặc còn thư mục con sẽ được giữ lại kèm lý do. Chọn cả thư mục cha và con thì
              con được xoá trước.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-40 list-disc overflow-y-auto pl-5 text-sm">
            {confirmFolders.map((folder) => (
              <li key={folder.id}>{folder.label}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmIds(null)}>
              Huỷ
            </Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={submitDelete}>
              {pending ? "Đang xoá..." : "Xoá thư mục"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
