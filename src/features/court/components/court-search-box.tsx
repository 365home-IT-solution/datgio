"use client";

import { MapPin, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import type { CourtHit } from "@/features/court/search-courts";

const DEBOUNCE_MS = 200;
const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/**
 * Ô tìm sân ở header: gõ tên, địa chỉ hoặc khu vực (không cần dấu) thì hiện gợi ý; mũi tên chọn, Enter mở sân đang chọn
 * hoặc trang kết quả, Esc đóng. Điện thoại chỉ hiện nút kính lúp dẫn tới trang kết quả.
 */
export function CourtSearchBox({ className }: { className?: string }) {
  const router = useRouter();
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [items, setItems] = useState<CourtHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Từ khoá của lần tìm đã xong gần nhất: chỉ báo "không thấy sân" khi kết quả khớp đúng từ khoá đang gõ
  const [settled, setSettled] = useState("");
  const query = text.trim();

  useEffect(() => {
    if (query.length === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/courts/search/?q=${encodeURIComponent(query)}&limit=6`, {
          signal: controller.signal,
        });
        const data = (await response.json()) as { items?: CourtHit[] };
        setItems(data.items ?? []);
        setSettled(query);
        setActive(-1);
      } catch {
        // Huỷ do gõ tiếp hoặc mạng lỗi: giữ gợi ý cũ
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const goResults = () => {
    setOpen(false);
    router.push(routes.courtSearch(query));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (items.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => ((current + step + items.length + 1) % (items.length + 1)) - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const hit = items[active];
      if (hit) {
        setOpen(false);
        router.push(routes.court(hit.slug));
      } else if (query) goResults();
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && query.length > 0;

  return (
    <div ref={root} className={cn("relative", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label="Tìm sân"
        placeholder="Tìm sân, khu vực"
        value={text}
        maxLength={60}
        autoComplete="off"
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-full border bg-background pr-4 pl-10 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Gợi ý sân"
          className="absolute top-full right-0 left-0 z-50 mt-2 max-h-96 overflow-y-auto rounded-2xl border bg-popover p-2 shadow-lg"
        >
          {items.map((hit, index) => (
            <li
              key={hit.id}
              role="option"
              id={`${listId}-${index}`}
              aria-selected={index === active}
            >
              <Link
                href={routes.court(hit.slug)}
                prefetch={false}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-start gap-3 rounded-xl px-3 py-2 text-sm hover:bg-muted",
                  index === active && "bg-muted",
                )}
              >
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{hit.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[hit.address, hit.wardName, hit.provinceName].filter(Boolean).join(", ")}
                  </span>
                </span>
                {hit.priceFrom !== null && (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    từ {money(hit.priceFrom)}
                  </span>
                )}
              </Link>
            </li>
          ))}
          {items.length === 0 && settled === query && (
            <li className="px-3 py-2 text-sm text-muted-foreground">Không thấy sân nào khớp.</li>
          )}
          <li role="presentation" className="mt-1 border-t pt-1">
            <button
              type="button"
              onClick={goResults}
              className="w-full rounded-xl px-3 py-2 text-left text-sm font-medium hover:bg-muted"
            >
              Xem tất cả kết quả cho &ldquo;{query}&rdquo;
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
