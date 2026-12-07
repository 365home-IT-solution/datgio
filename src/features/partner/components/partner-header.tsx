import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";

/**
 * Header trang đối tác: chỉ logo + nút thoát, không có thanh tìm kiếm. Bản nháp tự lưu sau mỗi
 * thay đổi nên "Lưu và thoát" chỉ cần rời trang.
 */
export function PartnerHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:h-20 lg:px-12">
        <Link href={routes.home} aria-label={`${siteConfig.name} — trang chủ`} className="shrink-0">
          <Image
            src="/logo.webp"
            alt={siteConfig.name}
            width={784}
            height={90}
            priority
            className="h-4 w-auto sm:h-5 lg:h-6"
          />
        </Link>
        <Button asChild variant="outline" className="h-9 rounded-full px-4">
          <Link href={signedIn ? routes.partnerListings : routes.home}>
            {signedIn ? "Lưu và thoát" : "Thoát"}
          </Link>
        </Button>
      </div>
    </header>
  );
}
