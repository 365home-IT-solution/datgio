import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { getPageSections, type SectionKey } from "@/services/backend/site-layout";
import { PageFrame } from "@/features/court/components/page-frame";
import { pageMetadata } from "@/services/wordpress/seo-pages";

/** SEO: WordPress → "SEO trang" có đường dẫn "/huong-dan-dat-san/". Thiếu thì dùng giá trị trong code. */
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(routes.howToBook, {
    title: "Hướng dẫn đặt sân",
    description:
      "Các bước đặt sân thể thao online: chọn môn, chọn sân và khung giờ, thanh toán tiền cọc và nhận mã đặt sân.",
  });
}

const STEPS = [
  {
    title: "Chọn môn và sân",
    text: "Chọn môn thể thao bạn muốn chơi, hoặc tìm theo khu vực, rồi mở trang chi tiết của sân để xem ảnh, tiện ích và bảng giá.",
  },
  {
    title: "Chọn sân chơi và khung giờ",
    text: "Chọn ngày, sân chơi và khung giờ còn trống. Khung giờ bạn chọn được giữ chỗ tạm thời trong lúc bạn hoàn tất đơn.",
  },
  {
    title: "Nhập thông tin và mã khuyến mãi",
    text: "Điền họ tên, số điện thoại và nhập mã khuyến mãi nếu có. Đăng nhập tài khoản để quản lý đơn dễ hơn.",
  },
  {
    title: "Thanh toán tiền cọc",
    text: "Quét mã QR để chuyển khoản. Đơn chưa thanh toán sau 60 phút sẽ tự huỷ và khung giờ được mở lại cho người khác.",
  },
  {
    title: "Nhận mã đặt sân và đến chơi",
    text: "Sau khi thanh toán, bạn nhận mã đơn để tra cứu trong mục Tài khoản. Đến đúng giờ và đưa mã cho nhân viên khi nhận sân.",
  },
];

const FAQ = [
  {
    q: "Tôi có thể huỷ hoặc đổi lịch không?",
    a: "Có. Mức hoàn tiền phụ thuộc thời điểm huỷ so với giờ chơi, được ghi trong mục Chính sách huỷ ở trang chi tiết của từng sân.",
  },
  {
    q: "Thời tiết xấu thì sao?",
    a: "Khi có mưa hoặc thời tiết xấu ảnh hưởng sân ngoài trời, bạn có thể được đổi lịch hoặc hoàn tiền theo chính sách của sân.",
  },
  {
    q: "Tôi không đăng nhập có đặt được không?",
    a: "Bạn có thể đặt với tư cách khách bằng số điện thoại, và tra cứu lại đơn bằng chính số điện thoại đó.",
  },
];

/** Hướng dẫn các bước đặt sân và câu hỏi thường gặp. */
export default async function HowToBookPage() {
  const sections = await getPageSections("how_to_book");
  const blocks: Record<SectionKey<"how_to_book">, React.ReactNode> = {
    steps: (
      <ol key="steps" className="mt-8 flex max-w-3xl flex-col gap-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4 rounded-2xl border p-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <div>
              <h2 className="font-semibold">{step.title}</h2>
              <p className="mt-1 text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    ),
    faq: (
      <section key="faq" className={cn("max-w-3xl", sections[0] === "faq" ? "mt-8" : "mt-12")}>
        <h2 className="text-xl font-semibold">Câu hỏi thường gặp</h2>
        <dl className="mt-4 divide-y rounded-2xl border">
          {FAQ.map((item) => (
            <div key={item.q} className="px-5 py-4">
              <dt className="font-medium">{item.q}</dt>
              <dd className="mt-1 text-muted-foreground">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>
    ),
    cta: (
      <div key="cta" className={sections[0] === "cta" ? "mt-8" : "mt-10"}>
        <Button asChild className="h-12 rounded-xl px-6">
          <Link href={routes.sports}>Chọn sân ngay</Link>
        </Button>
      </div>
    ),
  };
  return (
    <PageFrame
      trail={[{ name: "Hướng dẫn đặt sân", path: routes.howToBook }]}
      title="Hướng dẫn đặt sân"
      description="Đặt sân thể thao online qua 5 bước, mất chưa đến vài phút."
      extraSchema={[
        {
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: "Cách đặt sân thể thao online",
          step: STEPS.map((step, index) => ({
            "@type": "HowToStep",
            position: index + 1,
            name: step.title,
            text: step.text,
          })),
        },
        // Dữ liệu cấu trúc phải khớp nội dung đang hiện: ẩn khối câu hỏi thì bỏ luôn FAQPage
        ...(sections.includes("faq")
          ? [
              {
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: FAQ.map((item) => ({
                  "@type": "Question",
                  name: item.q,
                  acceptedAnswer: { "@type": "Answer", text: item.a },
                })),
              },
            ]
          : []),
      ]}
    >
      {sections.map((key) => blocks[key])}
    </PageFrame>
  );
}
