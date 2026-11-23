import { cn } from "@/lib/utils";

export type Stat = {
  label: string;
  value: string;
  /** Dòng nhỏ dưới con số; `tone` tô đỏ khi cần chú ý */
  hint: string;
  tone?: "bad";
};

/**
 * Hàng số liệu như trang Insights của Airbnb: nhãn xám, con số lớn, chú thích nhỏ, chữ trơn
 * (không khung, không badge), ngăn cách bằng đường kẻ mảnh.
 */
export function StatsRow({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-y-8 border-y py-8 @4xl/main:grid-cols-4">
      {stats.map((stat, i) => (
        <div
          key={stat.label}
          className={cn(
            "flex flex-col gap-1 pr-4",
            // Đường kẻ dọc giữa các cột (2 cột trên điện thoại, 4 cột trên máy tính)
            i % 2 === 1 && "border-l pl-6",
            i > 0 && "@4xl/main:border-l @4xl/main:pl-6",
          )}
        >
          <dt className="text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="text-[32px] leading-tight font-semibold tabular-nums">{stat.value}</dd>
          <dd
            className={cn(
              "text-sm",
              stat.tone === "bad" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {stat.hint}
          </dd>
        </div>
      ))}
    </dl>
  );
}
