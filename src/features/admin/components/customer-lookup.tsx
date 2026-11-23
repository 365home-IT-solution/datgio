"use client";

import { Search, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { findCustomers } from "@/app/admin/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomerHit } from "@/types/admin";

/**
 * Ô "Thành viên": gõ tên hoặc số điện thoại (từ 2 ký tự) để tìm khách đã có tài khoản, chọn một người
 * thì điền sẵn tên và số điện thoại. Bỏ trống nếu là khách vãng lai.
 */
export function CustomerLookup({
  selected,
  onSelect,
}: {
  selected: CustomerHit | null;
  onSelect: (customer: CustomerHit | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return;
    let cancelled = false;
    // Chờ người dùng ngừng gõ 250ms để không gọi backend sau mỗi phím
    const timer = setTimeout(() => {
      findCustomers(term)
        .then((result) => {
          if (cancelled) return;
          setHits(result);
          setOpen(true);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  if (selected) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Thành viên</span>
        <div className="flex h-12 items-center justify-between gap-3 rounded-xl border px-4">
          <span className="min-w-0 truncate text-base">
            {selected.name} · {selected.phone}
          </span>
          <button
            type="button"
            aria-label="Bỏ chọn thành viên"
            onClick={() => {
              onSelect(null);
              setQuery("");
              setHits([]);
            }}
            className="flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-muted"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-2">
      <Label htmlFor={id} className="text-sm font-medium">
        Thành viên
      </Label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Tìm theo tên hoặc số điện thoại"
          autoComplete="off"
          className="h-12 rounded-xl pr-4 pl-11 text-base md:text-base"
        />
      </div>
      {open && query.trim().length >= 2 && (
        <ul
          role="listbox"
          aria-label="Thành viên tìm được"
          className="absolute top-full left-0 z-20 mt-2 w-full rounded-2xl border bg-popover p-1.5 shadow-[0_8px_28px_rgb(0_0_0/0.14)]"
        >
          {hits.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">
              Không tìm thấy thành viên.
            </li>
          ) : (
            hits.map((hit) => (
              <li key={hit.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onSelect(hit);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-muted"
                >
                  <span className="truncate font-medium">{hit.name}</span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{hit.phone}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
