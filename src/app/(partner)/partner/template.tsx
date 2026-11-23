/**
 * Hiệu ứng khi chuyển giữa các trang khu quản lý (Hôm nay, Lịch, Bài đăng...): nội dung mờ dần và trượt
 * nhẹ lên. `template` được tạo mới mỗi lần chuyển trang nên hiệu ứng chạy lại.
 */
export default function PartnerDashboardTemplate({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 animate-in flex-col duration-300 ease-out fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none">
      {children}
    </div>
  );
}
