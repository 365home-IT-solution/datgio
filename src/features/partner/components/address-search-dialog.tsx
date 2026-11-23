"use client";

import { ArrowLeft, Loader2, MapPin, Pencil, Search, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DIALOG_MOTION } from "@/features/partner/dashboard/bottom-dialog";
import { cn } from "@/lib/utils";
import { suggestAddresses, type AddressSuggestion } from "@/services/geocoding/geocoding";

const MIN_QUERY = 3;
const DEBOUNCE_MS = 300;

const ROW =
  "h-auto w-full justify-start gap-3 rounded-xl px-2 py-2 text-left font-normal whitespace-normal";
const ICON = "flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted";

/**
 * Popup "Nhập địa chỉ của bạn": gõ ≥ 3 ký tự → danh sách "Được đề xuất", ↑/↓ để chọn, Enter để xác
 * nhận. Enter khi không chọn gợi ý nào = dùng đúng chữ đã gõ. "Tự nhập địa chỉ" bỏ qua gợi ý.
 */
export function AddressSearchDialog({
  open,
  onOpenChange,
  onSelect,
  onManual,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (text: string, suggestion?: AddressSuggestion) => void;
  onManual: () => void;
  /** Đang tra toạ độ sau khi chọn */
  busy: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_QUERY) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        setSuggestions(await suggestAddresses(text, controller.signal));
        setActive(-1);
      } catch {
        if (!controller.signal.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const visible = query.trim().length >= MIN_QUERY ? suggestions : [];

  const choose = (suggestion?: AddressSuggestion) => {
    if (busy) return;
    onSelect(suggestion?.text ?? query.trim(), suggestion);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && visible.length) {
      event.preventDefault();
      setActive((index) => (index + 1) % visible.length);
    } else if (event.key === "ArrowUp" && visible.length) {
      event.preventDefault();
      setActive((index) => (index <= 0 ? visible.length - 1 : index - 1));
    } else if (event.key === "Enter" && query.trim()) {
      event.preventDefault();
      choose(visible[active]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex max-h-[92dvh] flex-col gap-6 rounded-3xl p-5 max-sm:h-[92dvh] sm:max-w-xl sm:p-6",
          DIALOG_MOTION,
        )}
      >
        <div className="relative flex items-center justify-center pt-1">
          <Button
            variant="ghost"
            type="button"
            size="icon"
            onClick={() => onOpenChange(false)}
            aria-label="Đóng"
            className="absolute top-0 right-0 rounded-full"
          >
            <X aria-hidden className="size-4" />
          </Button>
          <DialogTitle className="text-xl font-semibold tracking-tight">
            Nhập địa chỉ của bạn
          </DialogTitle>
          <DialogDescription className="sr-only">
            Gõ địa chỉ chỗ ở rồi chọn một gợi ý, hoặc tự nhập địa chỉ.
          </DialogDescription>
        </div>

        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2"
          />
          <input
            autoFocus
            role="combobox"
            aria-expanded={visible.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            aria-label="Nhập địa chỉ chỗ ở của bạn"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Nhập địa chỉ của bạn"
            autoComplete="off"
            className="h-14 w-full rounded-full border-2 border-foreground bg-transparent pr-12 pl-12 text-base outline-none"
          />
          {loading || busy ? (
            <Loader2
              aria-hidden
              className="absolute top-1/2 right-4 size-5 -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : (
            query && (
              <Button
                variant="ghost"
                type="button"
                size="icon"
                onClick={() => setQuery("")}
                aria-label="Xoá nội dung đã nhập"
                className="absolute top-1/2 right-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full hover:bg-muted"
              >
                <X aria-hidden className="size-4" />
              </Button>
            )
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          <p className="text-sm font-medium text-muted-foreground">Được đề xuất</p>
          <ul id={listId} role="listbox" aria-label="Gợi ý địa chỉ" className="flex flex-col">
            {visible.map((suggestion, index) => (
              <li
                key={suggestion.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
              >
                <Button
                  variant="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => choose(suggestion)}
                  className={cn(ROW, index === active ? "bg-muted" : "hover:bg-muted")}
                >
                  <span className={ICON}>
                    <MapPin aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 text-sm">{suggestion.text}</span>
                </Button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            type="button"
            onClick={onManual}
            disabled={busy}
            className={cn(ROW, "hover:bg-muted")}
          >
            <span className={ICON}>
              <Pencil aria-hidden className="size-5" />
            </span>
            <span className="text-sm">Tự nhập địa chỉ</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Nút quay lại của popup xác nhận (về popup tìm kiếm). */
export function AddressBackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      type="button"
      size="icon"
      onClick={onClick}
      aria-label="Quay lại"
      className="absolute top-5 left-5 z-10 rounded-full sm:top-6 sm:left-6"
    >
      <ArrowLeft aria-hidden className="size-4" />
    </Button>
  );
}
