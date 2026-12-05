import Link from "next/link";

/** Phân trang bằng liên kết; `href(page)` dựng đường dẫn giữ nguyên bộ lọc */
export function CmsPager({
  page,
  total,
  limit,
  href,
}: {
  page: number;
  total: number;
  limit: number;
  href: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 text-sm">
      {page > 1 && (
        <Link prefetch={false} href={href(page - 1)} className="underline">
          Trang trước
        </Link>
      )}
      <span className="text-muted-foreground">
        Trang {page}/{pages}
      </span>
      {page < pages && (
        <Link prefetch={false} href={href(page + 1)} className="underline">
          Trang sau
        </Link>
      )}
    </nav>
  );
}
