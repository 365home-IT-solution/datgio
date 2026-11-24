"use client";

import { Check, ChevronDown, LoaderCircle, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import { foldVietnamese } from "@/lib/vietnamese";
import { CONTROL, FieldShell } from "./form-fields";

export type SearchOption = { code: number; name: string };

/**
 * Ô chọn một giá trị trong danh sách dài có ô tìm kiếm (không phân biệt dấu: "da nang" khớp "Đà Nẵng"), dùng
 * cho Tỉnh/Thành phố và Phường/Xã. Bàn phím: ↑ ↓ chọn dòng, Enter xác nhận, Esc đóng. `value = null` là chưa chọn.
 */
export function SearchSelect({
  label,
  hint,
  className,
  value,
  options,
  onChange,
  placeholder = "Chọn…",
  searchPlaceholder = "Tìm…",
  disabled,
  loading,
  error,
  onRetry,
}: {
  label: string;
  hint?: string;
  className?: string;
  value: SearchOption | null;
  options: SearchOption[];
  onChange: (option: SearchOption | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  /** Đang tải danh sách */
  loading?: boolean;
  /** Thông báo lỗi tải danh sách */
  error?: string;
  /** Bấm "Thử lại" khi tải danh sách lỗi */
  onRetry?: () => void;
}) {
  const id = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const shown = useMemo(() => {
    const needle = foldVietnamese(query.trim());
    return needle
      ? options.filter((option) => foldVietnamese(option.name).includes(needle))
      : options;
  }, [options, query]);

  // Dòng đang chọn bằng bàn phím luôn nằm trong vùng nhìn thấy
  useEffect(() => {
    if (!open) return;
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (option: SearchOption | null) => {
    onChange(option);
    setOpen(false);
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setQuery("");
      setActive(
        Math.max(
          0,
          options.findIndex((option) => option.code === value?.code),
        ),
      );
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(shown.length - 1, current + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter") {
      event.preventDefault(); // không gửi form
      const option = shown[active];
      if (option) choose(option);
    }
  };

  return (
    <FieldShell id={id} label={label} hint={hint} className={className}>
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={listId}
            disabled={disabled}
            className={cn(
              CONTROL,
              "flex w-full items-center justify-between gap-2 border border-input bg-background text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
              !value && "text-muted-foreground",
            )}
          >
            <span className="min-w-0 truncate">{value?.name ?? placeholder}</span>
            {loading ? (
              <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin" />
            ) : (
              <ChevronDown aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            )}
          </button>
        </PopoverTrigger>
        {/* Render qua portal, nằm ngoài layout admin nên phải tự gắn font */}
        <PopoverContent
          align="start"
          sideOffset={8}
          className={cn(
            brandFont.className,
            "w-(--radix-popover-trigger-width) min-w-64 gap-2 rounded-2xl border-0 p-2 shadow-[0_8px_28px_rgb(0_0_0/0.14)] ring-1 ring-black/5",
          )}
        >
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder={searchPlaceholder}
              aria-label={`Tìm ${label.toLowerCase()}`}
              className="h-10 rounded-xl pl-9 text-base md:text-base"
            />
          </div>
          <ul
            id={listId}
            ref={list}
            role="listbox"
            aria-label={label}
            className="max-h-72 overflow-y-auto"
          >
            {shown.map((option, index) => {
              const selected = option.code === value?.code;
              return (
                <li
                  key={option.code}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(option)}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-base",
                    index === active && "bg-muted",
                    selected && "font-semibold",
                  )}
                >
                  <span className="min-w-0 truncate">{option.name}</span>
                  {selected && <Check aria-hidden className="size-4 shrink-0" />}
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-muted-foreground">
              <p role="status">{loading ? "Đang tải…" : error || "Không có kết quả."}</p>
              {error && !loading && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="h-9 rounded-full border px-4 font-medium text-foreground hover:bg-muted"
                >
                  Thử lại
                </button>
              )}
            </div>
          )}
          {value && (
            <button
              type="button"
              onClick={() => choose(null)}
              className="flex h-10 items-center gap-2 rounded-xl border-t px-3 text-sm text-muted-foreground hover:bg-muted"
            >
              <X aria-hidden className="size-4" />
              Bỏ chọn
            </button>
          )}
        </PopoverContent>
      </Popover>
      {error && shown.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </FieldShell>
  );
}
