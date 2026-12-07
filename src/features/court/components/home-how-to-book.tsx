import Link from "next/link";
import { routes } from "@/constants/routes";

const STEPS = [
  {
    title: "Chọn sân và giờ",
    text: "Chọn môn hoặc tìm trên bản đồ, xem lịch trống rồi bấm vào các khung giờ muốn chơi.",
  },
  {
    title: "Điền thông tin",
    text: "Đặt bằng tài khoản, hoặc chỉ cần họ tên và số điện thoại. Giá hiện đầy đủ trước khi đặt.",
  },
  {
    title: "Chuyển khoản giữ chỗ",
    text: "Quét mã QR để thanh toán. Đơn được giữ 60 phút, quá hạn chưa thanh toán sẽ tự huỷ.",
  },
];

/** Cách đặt sân trong 3 bước, đúng với luồng đặt sân của website */
export function HomeHowToBook({ className }: { className?: string }) {
  return (
    <section aria-labelledby="home-how" className={className}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="home-how" className="text-xl font-semibold sm:text-2xl">
          Cách đặt sân
        </h2>
        <Link href={routes.howToBook} className="text-sm font-medium underline underline-offset-4">
          Xem hướng dẫn chi tiết
        </Link>
      </div>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="rounded-2xl border bg-card p-5">
            <p className="text-sm font-semibold text-primary">Bước {index + 1}</p>
            <h3 className="mt-1 font-semibold">{step.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
