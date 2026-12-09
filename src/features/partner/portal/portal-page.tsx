import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";

/** Khung một trang của khu đối tác: tiêu đề, mô tả; gói hết hạn thì thay nội dung bằng lời mời gia hạn */
export function PortalPage({
  title,
  description,
  locked,
  children,
}: {
  title: string;
  description?: string;
  locked?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {locked ? (
        <div className="rounded-2xl border p-6">
          <p>Gói dịch vụ đã hết hạn. Gia hạn để tiếp tục xem lịch và đơn đặt sân.</p>
          <Button asChild className="mt-4 rounded-full">
            <Link href={routes.partnerAccount}>Gia hạn gói</Link>
          </Button>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
