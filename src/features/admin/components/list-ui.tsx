import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Khối dựng chung cho các trang danh sách của admin (đặt phòng, phòng, chi nhánh) theo giao diện mẫu:
 * thẻ trắng chứa hàng thẻ trạng thái (có số lớn, thẻ đang lọc viền đen), rồi thẻ trắng chứa thanh lọc
 * và bảng với tiêu đề cột xám, dòng cao, hover nền nhạt.
 */

export type StageTile = {
  label: string;
  value: number | string;
  hint?: string;
  /** Có `href` thì thẻ là liên kết lọc */
  href?: string;
  active?: boolean;
};

export function StageStrip({ tiles, arrows }: { tiles: StageTile[]; arrows?: boolean }) {
  return (
    <section aria-label="Lọc theo trạng thái" className="rounded-3xl bg-background p-3">
      <ul className="flex [scrollbar-width:none] gap-1 overflow-x-auto">
        {tiles.map((tile, i) => {
          const body = (
            <>
              <span
                className={cn(
                  "inline-flex w-fit rounded-full bg-background px-3 py-1 text-xs font-medium",
                  tile.active && "bg-accent",
                )}
              >
                {tile.label}
              </span>
              <span className="text-4xl leading-none font-medium tabular-nums">{tile.value}</span>
              <span className="min-h-4 truncate text-xs text-muted-foreground">{tile.hint}</span>
            </>
          );
          const cls = cn(
            "flex min-w-0 flex-1 flex-col gap-4 rounded-3xl border-2 border-transparent bg-muted p-4 transition-colors",
            tile.href && "hover:border-foreground/30",
            tile.active && "border-foreground hover:border-foreground",
          );
          return (
            <li key={tile.label} className="flex min-w-36 flex-1 items-center gap-1">
              {tile.href ? (
                <Link
                  prefetch={false}
                  href={tile.href}
                  aria-current={tile.active ? "page" : undefined}
                  className={cls}
                >
                  {body}
                </Link>
              ) : (
                <div className={cls}>{body}</div>
              )}
              {arrows && i < tiles.length - 1 && (
                <ChevronRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Thẻ trắng của bảng: `toolbar` là hàng lọc phía trên (có thể bỏ trống) */
export function ListCard({
  toolbar,
  label,
  children,
}: {
  toolbar?: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={label} className="overflow-hidden rounded-3xl bg-background">
      {toolbar && <div className="flex flex-wrap items-center gap-2 p-4">{toolbar}</div>}
      <div className="flex flex-col gap-1.5 px-2 pb-2 md:px-3 md:pb-3">{children}</div>
    </section>
  );
}

/**
 * Tiêu đề cột. `cols` là class `md:grid-cols-[...]` dùng chung với từng dòng. Điện thoại ẩn tiêu đề
 * (mỗi dòng chỉ còn ô đầu và ô cuối).
 */
export function TableHead({ cols, labels }: { cols: string; labels: string[] }) {
  return (
    <div
      className={cn(
        "hidden rounded-2xl bg-muted/70 px-4 py-3 text-[13px] text-muted-foreground md:grid md:items-center md:gap-4",
        cols,
      )}
    >
      {labels.map((label, i) => (
        <span key={`${label}-${i}`} className="truncate">
          {label}
        </span>
      ))}
    </div>
  );
}

const ROW =
  "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-2xl px-3 py-3.5 after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-border/70 last:after:hidden hover:after:opacity-0 md:gap-4 md:px-4";

/** Dòng của bảng; có `href` thì cả dòng là liên kết. Ô phụ nên có `hidden md:block` để gọn trên điện thoại */
export function TableRow({
  cols,
  href,
  children,
}: {
  cols: string;
  href?: string;
  children: React.ReactNode;
}) {
  const cls = cn(ROW, cols, "transition-colors hover:bg-muted/70");
  return href ? (
    <Link prefetch={false} href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}

/** Ảnh đại diện tròn bằng chữ cái đầu của tên gọi (từ cuối trong họ tên tiếng Việt) */
export function Initial({ name }: { name: string }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-xs font-semibold">
      {name.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? "?"}
    </span>
  );
}

export type PillTone = "neutral" | "warn" | "good" | "bad" | "dark";

const TONES: Record<PillTone, string> = {
  neutral: "bg-foreground/10 text-muted-foreground",
  warn: "bg-warning/20 text-foreground",
  good: "bg-primary/10 text-primary",
  bad: "bg-destructive/10 text-destructive",
  dark: "bg-primary text-primary-foreground",
};

/** Nhãn trạng thái dạng viên thuốc, màu theo `tone` */
export function StatusPill({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: PillTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Thanh tiến độ mảnh (0–1) như cột hạn hợp đồng trong mẫu */
export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <span
      role="presentation"
      className={cn("block h-1.5 w-14 overflow-hidden rounded-full bg-muted", className)}
    >
      <span
        className="block h-full rounded-full bg-foreground"
        style={{ width: `${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%` }}
      />
    </span>
  );
}

/** Dòng báo trống ở giữa thẻ bảng */
export function EmptyRows({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-14 text-center text-muted-foreground">{children}</p>;
}
