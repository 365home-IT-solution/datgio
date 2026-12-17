import {
  BadgeCheck,
  CalendarDays,
  CircleDollarSign,
  Gift,
  MapPin,
  QrCode,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
import { CourtSignupForm } from "@/features/partner/components/court-signup-form";
import { PartnerPlans } from "@/features/partner/components/partner-plans";
import { partnerSubscriptionApi } from "@/services/backend/partner-subscription";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/dang-ky-hop-tac/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.partner, {
    title: "Đăng ký đối tác cho chủ sân thể thao",
    description: `Đưa sân pickleball, cầu lông, tennis, bóng đá của bạn lên ${siteConfig.name}: khách xem giờ trống, đặt lịch và chuyển khoản trực tuyến.`,
  });
}

/* Chỉ nêu những gì nền tảng đang có thật; đối tác chưa tự quản lý sân trên trang quản trị. */
const FEATURES = [
  {
    icon: CalendarDays,
    title: "Lịch trống theo thời gian thực",
    text: "Khách thấy ngay khung giờ còn trống và đặt trực tuyến, hệ thống không cho đặt trùng.",
  },
  {
    icon: CircleDollarSign,
    title: "Giá theo khung giờ",
    text: "Mỗi sân chơi, mỗi khung giờ một mức giá riêng cho giờ thường và giờ cao điểm.",
  },
  {
    icon: Gift,
    title: "Khuyến mãi và mã giảm giá",
    text: "Gắn ưu đãi cho khung giờ vắng khách, hệ thống tự tính khi khách đặt.",
  },
  {
    icon: MapPin,
    title: "Hiện trên bản đồ tìm sân",
    text: "Sân của bạn có mặt trên bản đồ, danh sách theo môn và theo khu vực, kèm chỉ đường.",
  },
  {
    icon: QrCode,
    title: "Chuyển khoản QR về tài khoản của bạn",
    text: "Khách quét mã QR theo tài khoản nhận tiền của sân.",
  },
  {
    icon: ReceiptText,
    title: "Đối soát rõ ràng",
    text: "Xem gói dịch vụ và đối soát hoa hồng trong khu đối tác.",
  },
];

const STEPS = [
  { title: "Gửi thông tin sân", text: "Điền biểu mẫu bên dưới, chỉ mất vài phút." },
  {
    title: "Được duyệt và thiết lập",
    text: "Chúng tôi liên hệ, cấp tài khoản và hỗ trợ tạo sân, khung giờ, bảng giá.",
  },
  {
    title: "Nhận khách đặt lịch",
    text: "Sân xuất hiện trên website, sẵn sàng nhận khách đặt trực tuyến.",
  },
];

const CONTAINER = "mx-auto max-w-[1200px] px-4";

async function Plans() {
  await connection();
  const plans = await partnerSubscriptionApi.publicPlans().catch(() => []);
  return <PartnerPlans plans={plans} className={`${CONTAINER} pt-12 sm:pt-16`} />;
}

/** Trang "Làm đối tác" cho chủ sân: giới thiệu, tính năng, quy trình, gói dịch vụ và biểu mẫu đăng ký. */
export default async function BecomeAPartnerPage() {
  const sections = await getPageSections("partner_signup");
  const blocks: Record<SectionKey<"partner_signup">, React.ReactNode> = {
    hero: (
      <section
        key="hero"
        className={cn(
          "bg-primary px-4 py-14 text-center text-primary-foreground sm:py-20",
          // Đổi chỗ xuống giữa trang thì cách khối phía trên
          sections[0] !== "hero" && "mt-12 sm:mt-16",
        )}
      >
        <div className="mx-auto max-w-3xl">
          <p className="inline-block rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold tracking-wide uppercase">
            Dành cho chủ sân thể thao
          </p>
          <h1 className="mt-4 text-3xl font-bold sm:text-5xl">
            Trở thành đối tác của {siteConfig.name}
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm opacity-90 sm:text-base">
            Đưa sân của bạn lên nền tảng đặt lịch trực tuyến để tiếp cận thêm khách mới và nhận đặt
            sân cả ngoài giờ trực máy.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#dang-ky"
              className="inline-flex h-12 items-center rounded-full bg-card px-7 text-sm font-semibold text-foreground hover:bg-card/90"
            >
              Đăng ký làm đối tác
            </a>
            <Link
              href={routes.partnerLogin}
              prefetch={false}
              className="inline-flex h-12 items-center rounded-full border border-white/50 px-7 text-sm font-semibold hover:bg-white/10"
            >
              Đã là đối tác? Đăng nhập
            </Link>
          </div>
        </div>
      </section>
    ),
    features: (
      <section
        key="features"
        aria-labelledby="partner-features"
        className={`${CONTAINER} pt-12 sm:pt-16`}
      >
        <h2 id="partner-features" className="text-center text-2xl font-semibold sm:text-3xl">
          Sân của bạn được gì
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border bg-card p-6">
              <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon aria-hidden className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    ),
    steps: (
      <section
        key="steps"
        aria-labelledby="partner-steps"
        className={`${CONTAINER} pt-12 sm:pt-16`}
      >
        <h2 id="partner-steps" className="text-center text-2xl font-semibold sm:text-3xl">
          Quy trình hợp tác
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-2xl border bg-card p-6 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
                {index + 1}
              </span>
              <h3 className="mt-3 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    ),
    plans: (
      <Suspense key="plans" fallback={null}>
        <Plans />
      </Suspense>
    ),
    signup_form: (
      <section
        key="signup_form"
        id="dang-ky"
        aria-labelledby="partner-signup"
        className="mx-auto max-w-xl scroll-mt-28 px-4 py-12 sm:py-16"
      >
        <h2 id="partner-signup" className="text-center text-2xl font-semibold sm:text-3xl">
          Đăng ký đối tác
        </h2>
        <p className="mt-2 flex items-start justify-center gap-2 text-center text-sm text-muted-foreground">
          <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
          Chúng tôi duyệt và liên hệ qua số điện thoại, kèm tài khoản đăng nhập.
        </p>
        <CourtSignupForm />
      </section>
    ),
  };
  const last = sections.at(-1);
  return (
    // Chỉ biểu mẫu có đệm dưới: khối khác nằm cuối thì thêm đệm để không dính chân trang
    <div className={last === "signup_form" || last === "hero" ? undefined : "pb-12 sm:pb-16"}>
      {sections.map((key) => blocks[key])}
    </div>
  );
}
