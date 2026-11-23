"use client";

import { ChevronRight, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AdminPostRow } from "@/features/admin/admin-posts";
import {
  isSeoView,
  SEO_VIEW_KEYS as VIEW_KEYS,
  SEO_VIEWS as VIEWS,
  type SeoView,
} from "@/features/admin/seo-views";
import { cn } from "@/lib/utils";
import { issueSummary, PostDetailDrawer } from "./post-detail-drawer";
import { PostThumb } from "./post-thumb";
import { ScoreBadge } from "./score-badge";

const PAGE_SIZE = 10;

/** Nút lọc dạng viên thuốc như bộ lọc của Airbnb: viền xám, đang chọn thì viền đen nền xám nhạt */
const PILL =
  "h-10 shrink-0 rounded-full border px-4 text-sm font-medium data-[state=on]:border-foreground data-[state=on]:bg-muted";

/**
 * Danh sách bài theo kiểu danh sách chỗ ở của Airbnb: lọc dạng viên thuốc, nút tìm kiếm tròn, mỗi bài
 * một dòng (ảnh thu nhỏ, tên, từ khoá, vấn đề, điểm). Bấm dòng mở ngăn chi tiết chấm điểm.
 */
export function SeoPostList({
  rows,
  timezone,
  initialView = "all",
}: {
  rows: AdminPostRow[];
  timezone: string;
  initialView?: SeoView;
}) {
  const [view, setView] = useState<SeoView>(initialView);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const formatDate = useMemo(
    () => new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: timezone }).format,
    [timezone],
  );
  const counts = useMemo(
    () => Object.fromEntries(VIEW_KEYS.map((key) => [key, rows.filter(VIEWS[key].test).length])),
    [rows],
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        VIEWS[view].test(row) &&
        (!q ||
          row.title.toLowerCase().includes(q) ||
          (row.focusKeyword ?? "").toLowerCase().includes(q)),
    );
  }, [rows, view, query]);
  const visible = filtered.slice(0, limit);

  return (
    <section aria-label="Danh sách bài viết" className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        {searching ? (
          <div className="relative flex-1">
            <Search
              aria-hidden
              className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              autoFocus
              aria-label="Tìm bài viết"
              placeholder="Tìm theo tên bài hoặc từ khoá"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(PAGE_SIZE);
              }}
              className="h-12 rounded-full pr-12 pl-11 text-base"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Đóng tìm kiếm"
              onClick={() => {
                setSearching(false);
                setQuery("");
              }}
              className="absolute top-1/2 right-1.5 size-9 -translate-y-1/2 rounded-full"
            >
              <X aria-hidden />
            </Button>
          </div>
        ) : (
          <>
            <ToggleGroup
              type="single"
              value={view}
              onValueChange={(value) => {
                if (isSeoView(value)) {
                  setView(value);
                  setLimit(PAGE_SIZE);
                }
              }}
              aria-label="Lọc bài viết"
              className="-mx-1 flex min-w-0 flex-1 [scrollbar-width:none] gap-2 overflow-x-auto px-1 py-1"
            >
              {VIEW_KEYS.map((key) => (
                <ToggleGroupItem key={key} value={key} className={PILL}>
                  {VIEWS[key].label}
                  <span className="text-muted-foreground tabular-nums">{counts[key]}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Tìm bài viết"
              onClick={() => setSearching(true)}
              className="size-10 shrink-0 rounded-full bg-muted hover:bg-muted/80"
            >
              <Search aria-hidden />
            </Button>
          </>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-2xl border px-6 py-12 text-center text-muted-foreground">
          {query ? `Không có bài nào khớp “${query.trim()}”.` : "Không có bài nào trong mục này."}
        </p>
      ) : (
        <ul className="-mx-3 flex flex-col">
          {visible.map((row) => (
            <li key={row.id}>
              <PostDetailDrawer item={row}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-start gap-4 rounded-2xl px-3 py-3 text-left text-base font-normal whitespace-normal hover:bg-muted"
                >
                  <PostThumb image={row.image} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{row.title}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                      {row.focusKeyword ? `Từ khoá: ${row.focusKeyword}` : "Chưa có từ khoá chính"}
                      {" · "}
                      {formatDate(new Date(row.modified))}
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block truncate text-sm md:hidden",
                        row.errors > 0 || row.brokenLinks > 0
                          ? "text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      {issueSummary(row)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "hidden w-56 shrink-0 text-sm md:block",
                      row.errors > 0 || row.brokenLinks > 0
                        ? "text-destructive"
                        : "text-muted-foreground",
                    )}
                  >
                    {issueSummary(row)}
                  </span>
                  <ScoreBadge score={row.score} className="h-8 min-w-14 text-sm" />
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Button>
              </PostDetailDrawer>
            </li>
          ))}
        </ul>
      )}

      {filtered.length > visible.length && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setLimit((current) => current + PAGE_SIZE)}
          className="h-12 self-center rounded-xl px-6 text-base font-medium"
        >
          Xem thêm {Math.min(PAGE_SIZE, filtered.length - visible.length)} bài
        </Button>
      )}
    </section>
  );
}
