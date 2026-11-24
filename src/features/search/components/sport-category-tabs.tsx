import { Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { getSportCategories } from "@/services/backend/catalog";

/**
 * Hàng danh mục môn thể thao trên trang chủ: mỗi mục là ảnh tròn (hoặc biểu tượng nếu chưa có ảnh) và tên bên dưới,
 * cuộn ngang trên màn hình hẹp. Bấm một mục mở trang danh mục theo slug. Dữ liệu lấy từ admin (Danh mục sân) lúc
 * có request, nên build không cần backend chạy.
 */
export async function SportCategoryTabs({ className }: { className?: string }) {
  await connection();
  const categories = await getSportCategories();
  if (categories.length === 0) return null;

  return (
    <nav aria-label="Danh mục môn thể thao" className={className}>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:gap-4 sm:px-0">
        {categories.map((category) => (
          <li key={category.id} className="shrink-0">
            <Link
              href={routes.sportCategory(category.slug)}
              className={cn(
                "group flex w-24 flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center transition-colors hover:bg-muted sm:w-28",
                "focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
              )}
            >
              <span className="relative flex size-14 items-center justify-center overflow-hidden rounded-full border bg-background text-muted-foreground transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none sm:size-16">
                {category.imageUrl ? (
                  <Image
                    src={category.imageUrl}
                    alt=""
                    fill
                    unoptimized
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <Trophy aria-hidden className="size-6" />
                )}
              </span>
              <span className="line-clamp-2 text-sm font-medium group-hover:underline">
                {category.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Khung chờ cùng kích thước khi danh mục đang tải */
export function SportCategoryTabsSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex gap-2 overflow-hidden", className)}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex w-24 shrink-0 flex-col items-center gap-2 py-3 sm:w-28">
          <div className="size-14 animate-pulse rounded-full bg-muted sm:size-16" />
          <div className="h-4 w-16 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
