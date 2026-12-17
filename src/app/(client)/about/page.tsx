import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { cn } from "@/lib/utils";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/ve-chung-toi/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.about, {
    title: "Về chúng tôi",
    description: `${siteConfig.name} là nền tảng đặt sân thể thao online: tìm sân, xem giá theo khung giờ và đặt lịch nhanh chóng.`,
  });
}

const POINTS = [
  {
    title: "Nhiều môn, nhiều khu vực",
    text: "Bóng đá, cầu lông, tennis, pickleball và nhiều môn khác tại các khu vực gần bạn.",
  },
  {
    title: "Giá rõ ràng theo khung giờ",
    text: "Bảng giá công khai theo ngày trong tuần và giờ chơi, không phụ phí ẩn.",
  },
  {
    title: "Đặt nhanh, thanh toán gọn",
    text: "Chọn khung giờ còn trống, thanh toán cọc bằng mã QR và nhận mã đặt sân ngay.",
  },
];

/** Giới thiệu nền tảng. */
export default async function AboutPage() {
  const sections = await getPageSections("about");
  const blocks: Record<SectionKey<"about">, React.ReactNode> = {
    points: (
      <ul key="points" className="mt-8 grid gap-4 sm:grid-cols-3">
        {POINTS.map((point) => (
          <li key={point.title} className="rounded-2xl border p-5">
            <h2 className="font-semibold">{point.title}</h2>
            <p className="mt-2 text-muted-foreground">{point.text}</p>
          </li>
        ))}
      </ul>
    ),
    owners: (
      <section
        key="owners"
        className={cn("max-w-3xl", sections[0] === "owners" ? "mt-8" : "mt-12")}
      >
        <h2 className="text-xl font-semibold">Dành cho chủ sân</h2>
        <p className="mt-3 text-muted-foreground">
          Nếu bạn đang vận hành sân thể thao, hãy liên hệ để đưa sân lên hệ thống: nhận đặt lịch
          online, quản lý bảng giá, khuyến mãi và theo dõi doanh thu ở một nơi.
        </p>
      </section>
    ),
    actions: (
      <div key="actions" className="mt-8 flex flex-wrap gap-3">
        <Button asChild className="h-12 rounded-xl px-6">
          <Link href={routes.sports}>Tìm sân</Link>
        </Button>
        <Button asChild variant="outline" className="h-12 rounded-xl px-6">
          <Link href={routes.contact}>Liên hệ</Link>
        </Button>
      </div>
    ),
  };
  return (
    <PageFrame
      trail={[{ name: "Về chúng tôi", path: routes.about }]}
      title="Về chúng tôi"
      description={`${siteConfig.name} giúp người chơi thể thao tìm và đặt sân dễ dàng, đồng thời giúp chủ sân quản lý lịch và doanh thu gọn gàng.`}
    >
      {sections.map((key) => blocks[key])}
    </PageFrame>
  );
}
