import Image from "next/image";
import { cn } from "@/lib/utils";

export type VideoFacadeProps = {
  poster?: string;
  title: string;
  /**
   * Video là phần tử LCP (đầu trang)? → poster tải với `fetchPriority="high"` + `loading="eager"`.
   * Mặc định poster lazy-load.
   */
  priority?: boolean;
  /** Đang tải player — hiện spinner thay icon play. */
  loading?: boolean;
  onActivate?: () => void;
  className?: string;
};

/**
 * Lớp "mặt tiền" nhẹ (poster + nút play) hiển thị trước khi player thật được tải.
 * Giúp LCP chỉ phụ thuộc vào một ảnh, không phụ thuộc JS của player.
 */
export function VideoFacade({
  poster,
  title,
  priority = false,
  loading = false,
  onActivate,
  className,
}: VideoFacadeProps) {
  return (
    <button
      type="button"
      onClick={onActivate}
      aria-label={`Phát video: ${title}`}
      className={cn(
        "group absolute inset-0 grid place-items-center overflow-hidden bg-black outline-none focus-visible:ring-4 focus-visible:ring-ring",
        className,
      )}
    >
      {poster && (
        <Image
          src={poster}
          alt=""
          fill
          sizes="(min-width: 1024px) 960px, 100vw"
          fetchPriority={priority ? "high" : "auto"}
          loading={priority ? "eager" : "lazy"}
          className="object-cover opacity-90 transition-opacity group-hover:opacity-100"
        />
      )}
      <span className="relative grid size-16 place-items-center rounded-full bg-white/90 text-black shadow-lg transition-transform group-hover:scale-110">
        {loading ? (
          <span className="size-6 animate-spin rounded-full border-2 border-black/30 border-t-black" />
        ) : (
          <svg viewBox="0 0 24 24" className="ml-1 size-7" fill="currentColor" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </span>
    </button>
  );
}
