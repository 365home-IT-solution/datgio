import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Đăng ký đối tác",
  description: `Đăng ký đưa sân của bạn lên ${siteConfig.name}. Sau khi được duyệt bạn nhận tài khoản và dùng thử miễn phí.`,
};

/** Đối tác sân đăng ký công khai; admin duyệt rồi cấp tài khoản và gói dùng thử. */
export default function PartnerSignupPage() {
  return (
    <PageFrame
      trail={[{ name: "Đăng ký đối tác", path: routes.partnerSignup }]}
      title="Đăng ký đối tác"
      description="Điền thông tin cơ sở của bạn. Chúng tôi sẽ duyệt và liên hệ qua số điện thoại, kèm tài khoản đăng nhập và thời gian dùng thử."
    >
      <SignupForm />
    </PageFrame>
  );
}
