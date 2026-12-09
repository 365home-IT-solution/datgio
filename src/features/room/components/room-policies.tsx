import { ChevronDown } from "lucide-react";
import Image from "next/image";

/** Biểu tượng 3D trong `public/icons/policies/` (192px, đã cắt sát viền) */
const POLICIES: { icon: string; title: string; text: string }[] = [
  {
    icon: "/icons/policies/instant-booking.webp",
    title: "Đặt phòng tức thì",
    text: "Chọn khung giờ còn trống và xác nhận đặt phòng ngay trên website hoặc ứng dụng, không cần gọi điện trước.",
  },
  {
    icon: "/icons/policies/clear-pricing.webp",
    title: "Giá minh bạch",
    text: "Giá hiển thị theo đúng khung giờ đã chọn, dịch vụ thêm (nếu có) được liệt kê riêng trước khi thanh toán.",
  },
  {
    icon: "/icons/policies/online-payment.webp",
    title: "Thanh toán trực tuyến",
    text: "Thanh toán ngay trên website hoặc ứng dụng datgio.vn qua các phương thức được hỗ trợ ở bước thanh toán.",
  },
  {
    icon: "/icons/policies/reschedule.webp",
    title: "Huỷ / đổi lịch rõ ràng",
    text: "Chính sách huỷ / đổi lịch được hiển thị cụ thể trong bước đặt phòng trước khi thanh toán.",
  },
];

/** Chính sách đặt phòng ("Những điều cần biết"): lưới 4 mục có biểu tượng. */
export function RoomPolicies() {
  return (
    <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
      {POLICIES.map(({ icon, title, text }) => (
        <li key={title}>
          <Image src={icon} alt="" width={40} height={40} className="size-10 object-contain" />
          <p className="mt-3 font-semibold">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Câu hỏi thường gặp: mỗi câu mở / đóng được (thẻ `details`, không cần JavaScript). */
export function RoomFaq({ roomName }: { roomName: string }) {
  const faqs = [
    {
      question: `Làm sao để đặt ${roomName}?`,
      answer:
        "Chọn một hoặc nhiều khung giờ còn trống ở lịch đặt phòng, thêm dịch vụ nếu cần, rồi bấm Đặt phòng và điền thông tin. Sau đó quét mã QR để thanh toán.",
    },
    {
      question: "Giá hiển thị đã bao gồm những gì?",
      answer:
        "Giá theo khung giờ đã gồm tiền phòng và các tiện nghi có sẵn trong phòng. Dịch vụ thêm (nước uống, đồ ăn nhẹ, trang trí...) tính riêng và hiện rõ trong chi tiết thanh toán.",
    },
    {
      question: "Có thể huỷ hoặc đổi lịch đặt phòng không?",
      answer:
        "Có. Khi huỷ, bạn được hoàn từ 70% tiền phòng (trừ 10% phí xử lý). Điều kiện cụ thể hiện ở bước đặt phòng trước khi thanh toán.",
    },
    {
      question: "Thanh toán bằng cách nào?",
      answer:
        "Sau khi bấm Đặt phòng, bạn được chuyển sang quét mã QR để thanh toán chuyển khoản. Phòng được giữ 15 phút chờ thanh toán.",
    },
  ];

  return (
    <div className="divide-y rounded-3xl border">
      {faqs.map((faq) => (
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
  );
}
