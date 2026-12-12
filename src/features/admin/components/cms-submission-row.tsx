"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { CmsSubmission } from "@/types/admin";
import { CmsDeleteButton, useCmsCall } from "./cms-ui";
import { StatusPill } from "./list-ui";
import { formatDateTime } from "@/features/admin/format";

/** Một lượt gửi biểu mẫu: hiện đủ các giá trị khách nhập, đánh dấu đã xem, xoá */
export function CmsSubmissionCard({ item }: { item: CmsSubmission }) {
  const router = useRouter();
  const { busy, error, call } = useCmsCall(() => router.refresh());
  return (
    <article className="flex flex-col gap-3 rounded-2xl border p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{item.formName}</h3>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(item.createdAt)}
            {item.isViewed && item.viewedBy ? ` · ${item.viewedBy} đã xem` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={item.isViewed ? "neutral" : "warn"}>
            {item.isViewed ? "Đã xem" : "Mới"}
          </StatusPill>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            className="h-9 rounded-full px-3 text-sm"
            onClick={() => void call({ op: "viewed", id: item.id, viewed: !item.isViewed })}
          >
            {item.isViewed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {item.isViewed ? "Bỏ đã xem" : "Đã xem"}
          </Button>
          <CmsDeleteButton
            resource="cms-form-submissions"
            id={item.id}
            label={`lượt gửi #${item.id}`}
          />
        </div>
      </header>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {item.values.map((value) => (
          <div key={value.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{value.label}</dt>
            <dd className="break-words whitespace-pre-line">
              {value.value && /^form\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.\w+\|/.test(value.value) ? (
                <a
                  href={`/api/admin/cccd?path=${encodeURIComponent(value.value.split("|")[0])}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  {value.value.split("|").slice(1).join("|") || "Tệp đính kèm"}
                </a>
              ) : (
                value.value || "—"
              )}
            </dd>
          </div>
        ))}
      </dl>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </article>
  );
}
