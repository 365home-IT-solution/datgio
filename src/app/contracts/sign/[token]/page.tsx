import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { brandFont } from "@/config/fonts";
import { BackendError } from "@/services/backend/client";
import { contractPublicApi } from "@/services/backend/contract-public";
import { ContractBody } from "../../contract-body";
import { SignForm } from "./sign-form";

export const metadata: Metadata = { title: "Ký hợp đồng", robots: { index: false } };

async function Contract({ params }: { params: PageProps<"/contracts/sign/[token]">["params"] }) {
  const { token } = await params;
  const view = await contractPublicApi.signing(token).catch((error: unknown) => {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  });
  if (!view) notFound();
  return (
    <>
      <ContractBody view={view} />
      {view.partnerSignedAt ? (
        <p className="rounded-xl border p-4 text-sm">
          Đã ký bởi {view.partnerSignedByName} lúc{" "}
          {new Date(view.partnerSignedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
          .
        </p>
      ) : (
        <SignForm token={token} defaultName={view.representativeName ?? ""} />
      )}
    </>
  );
}

export default function SignContractPage({ params }: PageProps<"/contracts/sign/[token]">) {
  return (
    <main className={`${brandFont.className} mx-auto flex max-w-2xl flex-col gap-6 p-6`}>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Đang tải hợp đồng…</p>}>
        <Contract params={params} />
      </Suspense>
    </main>
  );
}
