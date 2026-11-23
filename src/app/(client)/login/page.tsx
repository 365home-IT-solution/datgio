import { ChevronDown } from "lucide-react";
import Image from "next/image";
import { routes } from "@/constants/routes";
import { pageMetadata } from "@/services/wordpress/seo-pages";
import { LoginPanel } from "./login-panel";

/** SEO: WordPress → "SEO trang" có đường dẫn "/dang-nhap/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata() {
  return pageMetadata(routes.login, {
    title: "Đăng nhập tài khoản 365home",
    description:
      "Đăng nhập 365home bằng số điện thoại và mã Zalo để đặt homestay, khách sạn, mini house nhanh hơn, quản lý đơn và nhận ưu đãi thành viên.",
  });
}

/** Biểu tượng 3D trong `public/icons/benefits/` (192px, đã cắt sát viền) */
const BENEFITS: { icon: string; title: string; text: string }[] = [
  {
    icon: "/icons/benefits/wishlist.webp",
    title: "Lưu danh sách yêu thích",
    text: "Lưu các phòng bạn thích để so sánh, theo dõi giá và đặt nhanh hơn.",
  },
  {
    icon: "/icons/benefits/manage-bookings.webp",
    title: "Quản lý đơn đặt phòng",
    text: "Xem lịch sử đặt phòng, chi tiết từng đơn và hoá đơn ở một nơi.",
  },
  {
    icon: "/icons/benefits/member-deals.webp",
    title: "Nhận ưu đãi thành viên",
    text: "Tự động nhận khuyến mãi và mã giảm giá dành riêng cho thành viên.",
  },
  {
    icon: "/icons/benefits/quick-booking.webp",
    title: "Đặt phòng nhanh",
    text: "Họ tên và số điện thoại được điền sẵn, không cần nhập lại mỗi lần đặt.",
  },
];

const FAQS = [
  {
    question: "Làm thế nào để tạo tài khoản 365home?",
    answer:
      "Nhập số điện thoại và mã xác minh gửi qua Zalo. Nếu số chưa có tài khoản, bạn điền họ tên, ngày sinh (và mật khẩu nếu muốn) ngay tại đây, không cần sang trang khác.",
  },
  {
    question: "Quên mật khẩu phải làm sao?",
    answer:
      "Chọn đăng nhập bằng mã Zalo: nhập số điện thoại đã đăng ký và mã xác minh là vào được tài khoản.",
  },
  {
    question: "Không đăng nhập thì có đặt phòng được không?",
    answer:
      "Vẫn được, bạn chỉ cần nhập thông tin liên hệ khi đặt phòng. Đăng nhập giúp điền sẵn thông tin, lưu lịch sử đặt phòng và nhận ưu đãi thành viên.",
  },
  {
    question: "Có thể đăng nhập bằng mật khẩu thay vì mã Zalo không?",
    answer:
      "Có, nếu bạn đã đặt mật khẩu lúc đăng ký: chọn “Đăng nhập bằng mật khẩu” rồi nhập số điện thoại và mật khẩu.",
  },
];

/** Trang đăng nhập / đăng ký. URL công khai `/dang-nhap/` (đường dẫn cũ của 365home.vn, rewrite trong next.config). */
export default function LoginPage() {
  return (
    <div
      data-compact-header
      data-header-line
      className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-12 lg:py-16"
    >
      <LoginPanel />

      <section aria-labelledby="benefits-heading" className="mt-14 border-t pt-12">
        <h2 id="benefits-heading" className="text-[22px] font-semibold">
          Lợi ích khi đăng nhập 365home
        </h2>
        <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(({ icon, title, text }) => (
            <li key={title}>
              <Image src={icon} alt="" width={40} height={40} className="size-10 object-contain" />
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq-heading" className="mt-12 border-t pt-12">
        <h2 id="faq-heading" className="text-[22px] font-semibold">
          Câu hỏi thường gặp
        </h2>
        <div className="mt-6 divide-y rounded-3xl border">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group px-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-medium outline-none focus-visible:underline [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ChevronDown
                  aria-hidden
                  className="size-5 shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="pb-5 leading-relaxed text-muted-foreground">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
