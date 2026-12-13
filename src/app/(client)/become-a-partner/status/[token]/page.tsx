import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { routes } from "@/constants/routes";
import { PageFrame } from "@/features/court/components/page-frame";
import { partnerSubscriptionApi } from "@/services/backend/partner-subscription";

export const metadata: Metadata = {
  title: "Trạng thái đăng ký đối tác",
  robots: { index: false, follow: false },
};

const LABEL = {
  pending: "Đang chờ duyệt",
  approved: "Đã được duyệt",
  rejected: "Chưa được chấp nhận",
} as const;

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";

async function Status({ params }: Pick<PageProps<"/become-a-partner/status/[token]">, "params">) {
  const { token } = await params;
  const info = /^[0-9a-f]{48}$/.test(token)
    ? await partnerSubscriptionApi.signupStatus(token).catch(() => null)
    : null;
  if (!info) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">
          Không tìm thấy đăng ký với mã này. Kiểm tra lại đường dẫn bạn đã lưu lúc đăng ký.
        </p>
        <Link href={routes.partner} className="mt-4 inline-block font-medium underline">
          Đăng ký làm đối tác
        </Link>
      </div>
    );
  }
  return (
    <dl className="mt-8 grid max-w-xl gap-4 rounded-2xl border p-6">
      <div>
        <dt className="text-sm text-muted-foreground">Cơ sở</dt>
        <dd className="font-medium">{info.name}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">Trạng thái</dt>
        <dd className="text-lg font-semibold">{LABEL[info.status]}</dd>
      </div>
      {info.submittedAt && (
        <div>
          <dt className="text-sm text-muted-foreground">Ngày gửi</dt>
          <dd>{day(info.submittedAt)}</dd>
        </div>
      )}
      {info.status === "approved" && (
        <p className="text-sm">
          Tài khoản đăng nhập đã được gửi về email bạn đăng ký. Bạn đăng nhập bằng số điện thoại tại
          trang đăng nhập đối tác.
        </p>
      )}
      {info.status === "rejected" && info.rejectReason && (
        <div>
          <dt className="text-sm text-muted-foreground">Lý do</dt>
          <dd>{info.rejectReason}</dd>
        </div>
      )}
    </dl>
  );
}

/** Tra cứu trạng thái đăng ký đối tác bằng mã nhận lúc đăng ký (như trang theo dõi đăng ký của 365sport). */
export default function PartnerSignupStatusPage({
  params,
}: PageProps<"/become-a-partner/status/[token]">) {
  return (
    <PageFrame
      trail={[
        { name: "Làm đối tác", path: routes.partner },
        { name: "Trạng thái đăng ký", path: routes.partner },
      ]}
      title="Trạng thái đăng ký đối tác"
      description="Theo dõi đăng ký của bạn bằng đường dẫn đã lưu lúc gửi form."
    >
      <Suspense fallback={<div className="mt-8 h-48" aria-hidden />}>
        <Status params={params} />
      </Suspense>
    </PageFrame>
  );
}
