import { ChevronDown } from "lucide-react";
import { JsonLd } from "@/components/seo/json-ld";
import { getFaq } from "@/services/backend/public-content";

/** Mã bộ hỏi đáp (CMS > Hỏi đáp) hiện ở trang chủ; chưa tạo thì dùng các câu mặc định bên dưới */
const HOME_FAQ_SLUG = "trang-chu";

/** Câu trả lời phải khớp luồng thật (giữ chỗ 60 phút, thanh toán chuyển khoản, tra cứu theo số điện thoại) */
const QUESTIONS = [
  {
    question: "Đặt sân có cần tạo tài khoản không?",
    answer:
      "Không bắt buộc. Bạn chỉ cần họ tên và số điện thoại. Có tài khoản thì xem lại được lịch sử đặt sân và lưu sân yêu thích.",
  },
  {
    question: "Thanh toán bằng cách nào?",
    answer:
      "Chuyển khoản bằng mã QR hiện sau khi đặt. Đơn được giữ 60 phút; quá thời gian này chưa thanh toán thì đơn tự huỷ và khung giờ mở lại.",
  },
  {
    question: "Xem lại đơn đã đặt ở đâu?",
    answer:
      "Vào mục Tra cứu đơn và nhập số điện thoại đã đặt. Khách có tài khoản xem trong trang Tài khoản.",
  },
  {
    question: "Muốn huỷ hoặc đổi giờ thì làm sao?",
    answer:
      "Liên hệ sân hoặc bộ phận hỗ trợ ở trang Liên hệ. Mức hoàn tiền khi huỷ theo chính sách của từng sân, ghi ở trang chi tiết sân.",
  },
];

/** Câu hỏi thường gặp, kèm dữ liệu cấu trúc FAQPage cho công cụ tìm kiếm */
export async function HomeFaq({ className }: { className?: string }) {
  const cms = await getFaq(HOME_FAQ_SLUG);
  const questions = cms && cms.items.length > 0 ? cms.items : QUESTIONS;
  return (
    <section aria-labelledby="home-faq" className={className}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: questions.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />
      <h2 id="home-faq" className="text-xl font-semibold sm:text-2xl">
        Câu hỏi thường gặp
      </h2>
      <div className="mt-4 divide-y rounded-2xl border bg-card">
        {questions.map((item) => (
          <details key={item.question} className="group px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium [&::-webkit-details-marker]:hidden">
              <h3>{item.question}</h3>
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
