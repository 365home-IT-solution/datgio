import { Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { routes } from "@/constants/routes";
import { canOptimizeImage } from "@/lib/image";
import { cn } from "@/lib/utils";
import { getSportCategories } from "@/services/backend/catalog";

/**
 * Hàng danh mục môn thể thao trên trang chủ: mỗi mục là ảnh (nền trong suốt, không khung; chưa có ảnh thì biểu tượng)
 * và tên bên dưới, luôn một hàng không xuống dòng: từ `sm` các mục chia đều bề rộng, thiếu chỗ (màn hình hẹp, nhiều
 * danh mục) thì cuộn ngang. Bấm một mục mở trang danh mục theo slug. Dữ liệu lấy từ admin (Danh mục sân) lúc
 * có request, nên build không cần backend chạy.
 */
export async function SportCategoryTabs({ className }: { className?: string }) {
  await connection();
  const categories = await getSportCategories();
  if (categories.length === 0) return null;

  return (
    <nav aria-label="Danh mục môn thể thao" className={className}>
      <ul className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {categories.map((category) => (
          <li key={category.id} className="w-24 shrink-0 sm:w-auto sm:min-w-28 sm:flex-1">
            <Link
              href={routes.sportCategory(category.slug)}
              className={cn(
                "group flex flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center",
                "focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none",
              )}
            >
              <span className="relative flex size-20 items-center justify-center text-muted-foreground transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none sm:size-24">
                {category.imageUrl ? (
                  <Image
                    src={category.imageUrl}
                    alt=""
                    fill
                    unoptimized={!canOptimizeImage(category.imageUrl)}
                    sizes="(min-width: 640px) 96px, 80px"
                    className="object-contain"
                  />
                ) : (
                  <Trophy aria-hidden className="size-10" />
                )}
              </span>
              <span className="line-clamp-2 text-sm font-medium underline-offset-4 group-hover:underline sm:text-base">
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
        <div key={i} className="flex w-24 shrink-0 flex-col items-center gap-2 py-2 sm:w-32">
          <div className="size-20 animate-pulse rounded-2xl bg-muted sm:size-24" />
          <div className="h-4 w-16 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
