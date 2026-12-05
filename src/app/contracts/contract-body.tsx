import type { ContractPublicView } from "@/types/admin";

/** Nội dung hợp đồng dạng văn bản thuần (không render HTML) */
export function ContractBody({ view }: { view: ContractPublicView }) {
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">Hợp đồng {view.versionLabel}</h1>
        <p className="text-sm text-muted-foreground">{view.partnerName}</p>
      </header>
      <pre className="max-h-[60dvh] overflow-y-auto rounded-xl border p-4 text-sm leading-relaxed whitespace-pre-wrap">
        {view.content ?? "Phiên bản này chưa có nội dung."}
      </pre>
      <p className="font-mono text-xs break-all text-muted-foreground">sha256 {view.contentHash}</p>
    </div>
  );
}
