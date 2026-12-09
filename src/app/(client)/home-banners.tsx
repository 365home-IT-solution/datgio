import Image from "next/image";
import Link from "next/link";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { routes } from "@/constants/routes";
import { isExternal, safeHref } from "@/lib/safe-url";
import { cn } from "@/lib/utils";
import { getBanners } from "@/services/backend/public-content";

type Banner = {
  src: string;
  width: number;
  height: number;
  /** Chữ nằm sẵn trong ảnh nên `alt` phải đọc lại đủ nội dung */
  alt: string;
  href?: string;
  /** Ảnh admin tải lên (chưa biết kích thước thật, không qua tối ưu ảnh của Next) */
  remote?: boolean;
};

const BANNERS: Banner[] = [
  {
    src: "/banners/book-court.webp",
    width: 1200,
    height: 420,
    alt: "datgio.vn: đặt sân thể thao online, giữ chỗ ngay. Xem giờ trống và chọn khung giờ bạn muốn.",
    href: routes.sports,
  },
  {
    src: "/banners/find-nearby.webp",
    width: 1200,
    height: 420,
    alt: "datgio.vn: tìm sân gần bạn trên bản đồ. Xem giá, giờ mở cửa và chỉ đường tới sân.",
    href: routes.map,
  },
];

// Hiện khi còn banner để trượt; màn hình cảm ứng thì ẩn, người dùng vuốt
const NAV_BUTTON =
  "size-9 border-0 bg-card/90 shadow-md backdrop-blur hover:bg-card disabled:hidden pointer-coarse:hidden";

/**
 * Banner khuyến mãi trên trang chủ: máy tính hiện 2 banner cạnh nhau, điện thoại vuốt từng banner.
 * Lấy banner admin đang bật; chưa có banner nào thì dùng hai banner mặc định của website.
 */
export async function HomeBanners({ className }: { className?: string }) {
  const fromAdmin = await getBanners();
  const banners: Banner[] =
    fromAdmin.length > 0
      ? fromAdmin.map((item) => ({
          src: item.imageUrl,
          width: 1200,
          height: 420,
          alt: [item.title, item.description].filter(Boolean).join(". ") || "Ưu đãi từ datgio.vn",
          href: safeHref(item.url) ?? undefined,
          remote: true,
        }))
      : BANNERS;
  return (
    <Carousel opts={{ align: "start" }} aria-label="Ưu đãi" className={cn("relative", className)}>
      <CarouselContent className="-ml-3 sm:-ml-4">
        {banners.map((banner, index) => {
          const image = (
            <Image
              src={banner.src}
              alt={banner.alt}
              width={banner.width}
              height={banner.height}
              sizes="(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw"
              priority={index === 0}
              unoptimized={banner.remote}
              className="aspect-20/7 w-full object-cover"
            />
          );
          return (
            <CarouselItem key={banner.src} className="pl-3 sm:pl-4 md:basis-1/2">
              {banner.href ? (
                <Link
                  href={banner.href}
                  {...(isExternal(banner.href) && { target: "_blank", rel: "noopener noreferrer" })}
                  className="block overflow-hidden rounded-3xl transition-shadow duration-200 hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {image}
                </Link>
              ) : (
                <div className="overflow-hidden rounded-3xl">{image}</div>
              )}
            </CarouselItem>
          );
        })}
      </CarouselContent>
      <CarouselPrevious aria-label="Banner trước" className={cn(NAV_BUTTON, "left-3")} />
      <CarouselNext aria-label="Banner sau" className={cn(NAV_BUTTON, "right-3")} />
    </Carousel>
  );
}
