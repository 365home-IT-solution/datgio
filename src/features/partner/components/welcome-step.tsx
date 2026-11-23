"use client";

import { Button } from "@/components/ui/button";
import { ChevronRight, HousePlus } from "lucide-react";
import { useDraftStore } from "@/features/partner/draft-store";
import { usePartnerStore } from "@/features/partner/partner-store";

/** Màn đầu sau khi đăng nhập: chào đối tác và mời tạo bài đăng mới. */
export function WelcomeStep() {
  const fullName = usePartnerStore((state) => state.profile.fullName.trim());
  const next = useDraftStore((state) => state.next);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 py-8 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {fullName ? `Chào mừng ${fullName} quay trở lại` : "Chào mừng bạn quay trở lại"}
      </h1>
      <div className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold tracking-tight">Bắt đầu tạo bài đăng mới</h2>
        <Button
          variant="ghost"
          type="button"
          onClick={next}
          className="h-auto w-full justify-start gap-4 rounded-none border-b px-0 py-5 text-left text-base font-normal"
        >
          <HousePlus aria-hidden className="size-8 shrink-0" strokeWidth={1.5} />
          <span className="flex-1">Tạo bài đăng mới</span>
          <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
        </Button>
      </div>
    </div>
  );
}
