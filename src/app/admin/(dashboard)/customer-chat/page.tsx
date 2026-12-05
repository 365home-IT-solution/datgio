import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAdmin } from "@/features/admin/admin-api";
import { CustomerChat } from "@/features/admin/components/customer-chat";

export const metadata: Metadata = { title: "Tin nhắn khách hàng" };

async function Chat() {
  const initial = await loadAdmin((api, token) => api.chatList(token, {}));
  return <CustomerChat initial={initial} />;
}

export default function CustomerChatPage() {
  return (
    <>
      <section className="rounded-3xl bg-background p-5">
        <h1 className="truncate text-xl font-semibold">Tin nhắn khách hàng</h1>
        <p className="text-sm text-muted-foreground">
          Trả lời khách ở kênh chung hoặc kênh riêng của từng đơn. Tin mới tự cập nhật mỗi 5 giây.
        </p>
      </section>
      <Suspense>
        <Chat />
      </Suspense>
    </>
  );
}
