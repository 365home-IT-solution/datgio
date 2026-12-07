"use client";

import { Circle, CircleCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { EditorSection } from "@/features/partner/dashboard/editor-section";
import { isProfileComplete, type Listing } from "@/features/partner/partner-data";
import { usePartnerStore } from "@/features/partner/partner-store";
import { cn } from "@/lib/utils";

/** Tiến trình hợp đồng của bài đăng: đăng phòng → thông tin doanh nghiệp → 365home xác minh → ký hợp đồng. */
export function ContractSection({ listing }: { listing: Listing }) {
  const profileDone = usePartnerStore((state) => isProfileComplete(state.profile));
  const approved = listing.approvedAt !== null;

  const steps = [
    { title: "Đăng phòng", done: true, note: "Bạn đã gửi bài đăng." },
    {
      title: "Thêm thông tin doanh nghiệp",
      done: profileDone,
      note: profileDone
        ? "Đã đủ thông tin doanh nghiệp."
        : "Loại hình kinh doanh, người đại diện (CCCD) và tài khoản nhận tiền.",
    },
    {
      title: "datgio.vn xác minh chỗ ở",
      done: approved,
      note: "datgio.vn liên hệ qua Zalo trong 1–2 ngày làm việc.",
    },
    {
      title: "Ký hợp đồng hợp tác",
      done: approved,
      note: "Hợp đồng gửi qua Zalo để bạn xem và ký. Ký xong bài đăng được hiển thị với khách.",
    },
  ];

  return (
    <EditorSection
      title="Hợp đồng"
      description="Đăng phòng trước, ký hợp đồng sau. Theo dõi tiến trình ở đây."
    >
      <ol className="flex flex-col">
        {steps.map((step, index) => {
          const Icon = step.done ? CircleCheck : Circle;
          return (
            <li key={step.title} className="flex gap-4">
              <span className="flex flex-col items-center">
                <Icon
                  aria-hidden
                  className={cn("size-6 shrink-0", step.done ? "text-primary" : "text-border")}
                />
                {index < steps.length - 1 && <span className="w-px flex-1 bg-border" />}
              </span>
              <span className="flex flex-col gap-0.5 pb-6">
                <span className="font-medium">
                  {step.title}
                  <span className="sr-only">{step.done ? " (đã xong)" : " (chưa xong)"}</span>
                </span>
                <span className="text-sm text-muted-foreground">{step.note}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {!profileDone && (
        <Button asChild className="self-start rounded-full">
          <Link href={routes.partnerAccount}>Thêm thông tin doanh nghiệp</Link>
        </Button>
      )}
    </EditorSection>
  );
}
