import { brandFont } from "@/config/fonts";

/** Layout trang đối tác: không dùng header/footer của website (không có thanh tìm kiếm). */
export default function PartnerLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={`${brandFont.variable} flex flex-1 flex-col font-brand`}>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
