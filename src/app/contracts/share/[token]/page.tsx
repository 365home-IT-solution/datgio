import type { Metadata } from "next";
import { Suspense } from "react";
import { brandFont } from "@/config/fonts";
import { SharedContract } from "./shared-contract";

export const metadata: Metadata = { title: "Xem hợp đồng", robots: { index: false } };

async function Shared({ params }: { params: PageProps<"/contracts/share/[token]">["params"] }) {
  const { token } = await params;
  return <SharedContract token={token} />;
}

export default function ShareContractPage({ params }: PageProps<"/contracts/share/[token]">) {
  return (
    <main className={`${brandFont.className} mx-auto flex max-w-2xl flex-col gap-6 p-6`}>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Đang tải…</p>}>
        <Shared params={params} />
      </Suspense>
    </main>
  );
}
