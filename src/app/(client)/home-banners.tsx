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
import { cn } from "@/lib/utils";

type Banner = {
  src: string;
  width: number;
  height: number;
  /** Chữ nằm sẵn trong ảnh nên `alt` phải đọc lại đủ nội dung */
  alt: string;
  href?: string;
};

const BANNERS: Banner[] = [
  {
    src: "/banners/member-signup.webp",
    width: 1200,
    height: 420,
    alt: "Đăng ký thành viên 365HOME.VN, nhận ngay ưu đãi mới: tặng coupon giảm 200.000đ cho người dùng mới. Đăng ký ngay.",
    href: routes.login,
  },
  {
    src: "/banners/app-download.webp",
    width: 1029,
    height: 360,
    alt: "Nhận ưu đãi liền tay khi tải app 365HOME.VN: dùng ứng dụng để săn deals mỗi ngày, ưu đãi thành viên 200.000đ, giảm đến 55%. Có trên App Store và Google Play.",
  },
];

// Hiện khi còn banner để trượt; màn hình cảm ứng thì ẩn, người dùng vuốt
const NAV_BUTTON =
  "size-9 border-0 bg-card/90 shadow-md backdrop-blur hover:bg-card disabled:hidden pointer-coarse:hidden";

/** Banner khuyến mãi trên trang chủ: máy tính hiện 2 banner cạnh nhau, điện thoại vuốt từng banner. */
export function HomeBanners({ className }: { className?: string }) {
  return (
    <Carousel opts={{ align: "start" }} aria-label="Ưu đãi" className={cn("relative", className)}>
      <CarouselContent className="-ml-3 sm:-ml-4">
        {BANNERS.map((banner, index) => {
          const image = (
            <Image
              src={banner.src}
              alt={banner.alt}
              width={banner.width}
              height={banner.height}
              sizes="(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw"
              priority={index === 0}
              className="aspect-20/7 w-full object-cover"
            />
          );
          return (
            <CarouselItem key={banner.src} className="pl-3 sm:pl-4 md:basis-1/2">
              {banner.href ? (
                <Link
                  href={banner.href}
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
