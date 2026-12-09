import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { SupportChat } from "@/features/account/components/support-chat";
import { getBackendAccessToken } from "@/features/auth/backend-token";
import { getAccount } from "@/features/auth/session";
import { PageFrame } from "@/features/court/components/page-frame";
import { accountApi } from "@/services/backend/account";

export const metadata: Metadata = {
  title: "Chat hỗ trợ",
  robots: { index: false, follow: false },
};

async function Chat() {
  const account = await getAccount();
  const token = account?.kind === "customer" ? await getBackendAccessToken() : null;
  if (!token) {
    return (
      <div className="mt-8">
        <p className="text-muted-foreground">Đăng nhập để nhắn tin cho bộ phận hỗ trợ.</p>
        <Button asChild className="mt-4 rounded-xl">
          <Link href={routes.login}>Đăng nhập</Link>
        </Button>
      </div>
    );
  }
  const thread = await accountApi.chat(token).catch(() => null);
  if (!thread) {
    return <p className="mt-8 text-muted-foreground">Không tải được tin nhắn. Vui lòng thử lại.</p>;
  }
  return <SupportChat initial={thread.messages} initialHasMore={thread.hasMore} />;
}

/** Chat hỗ trợ của khách với quản trị (như chat chăm sóc khách của 365sport). */
export default function AccountChatPage() {
  return (
    <PageFrame
      trail={[
        { name: "Tài khoản", path: routes.account },
        { name: "Chat hỗ trợ", path: routes.accountChat },
      ]}
      title="Chat hỗ trợ"
      description="Nhắn tin trực tiếp cho bộ phận chăm sóc khách của datgio.vn."
    >
      <Suspense fallback={<div className="mt-8 h-96" aria-hidden />}>
        <Chat />
      </Suspense>
    </PageFrame>
  );
}
