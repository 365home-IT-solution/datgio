import { routes } from "@/constants/routes";
import { PartnerOnboarding } from "@/features/partner/components/partner-onboarding";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/dang-ky-hop-tac/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.partner, {
    title: "Đăng chỗ ở cùng datgio.vn",
    description:
      "Chủ homestay, khách sạn tự đăng chỗ ở lên datgio.vn theo từng bước đơn giản, sau đó ký hợp đồng hợp tác.",
  });
}

export default function PartnerPage() {
  return <PartnerOnboarding />;
}
