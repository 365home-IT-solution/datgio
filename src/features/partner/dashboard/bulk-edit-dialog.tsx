"use client";

import { ArrowLeft, ChevronRight, CircleCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { BulkAmenitiesForm } from "@/features/partner/dashboard/bulk-amenities-form";
import { BulkInteractionForm } from "@/features/partner/dashboard/bulk-interaction-form";
import { BulkTimesForm } from "@/features/partner/dashboard/bulk-times-form";
import type { Listing } from "@/features/partner/partner-data";

type Section = "amenities" | "check" | "quiet" | "interaction";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "amenities", label: "Tiện nghi" },
  { id: "check", label: "Nhận phòng và trả phòng" },
  { id: "quiet", label: "Khung giờ cần giữ yên lặng" },
  { id: "interaction", label: "Tuỳ chọn tương tác" },
];

/** Chỉnh sửa cùng lúc nhiều bài đăng đã chọn: chọn mục → nhập → lưu cho tất cả. */
export function BulkEditDialog({
  listings,
  open,
  onOpenChange,
}: {
  listings: Listing[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [section, setSection] = useState<Section | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const current = SECTIONS.find((item) => item.id === section);
  const done = () => {
    setSaved(current?.label ?? null);
    setSection(null);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setSection(null);
          setSaved(null);
        }
        onOpenChange(next);
      }}
    >
      <BottomDialogContent
        title={current ? current.label : `Chỉnh sửa ${listings.length} bài đăng`}
        description="Thay đổi áp dụng cho mọi bài đăng đã chọn"
        full
      >
        {section === null ? (
          <>
            {saved && (
              <p
                role="status"
                className="mb-2 flex items-center gap-2 rounded-xl bg-muted p-3 text-sm"
              >
                <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
                Đã lưu &quot;{saved}&quot; cho {listings.length} bài đăng.
              </p>
            )}
            <ul className="flex flex-col">
              {SECTIONS.map((item) => (
                <li key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-16 w-full justify-between rounded-xl px-2 text-base font-normal"
                    onClick={() => setSection(item.id)}
                  >
                    {item.label}
                    <ChevronRight aria-hidden className="text-muted-foreground" />
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              className="mb-3 -ml-2 self-start"
              onClick={() => setSection(null)}
            >
              <ArrowLeft />
              Các mục
            </Button>
            {section === "amenities" && <BulkAmenitiesForm listings={listings} onSaved={done} />}
            {(section === "check" || section === "quiet") && (
              <BulkTimesForm key={section} kind={section} listings={listings} onSaved={done} />
            )}
            {section === "interaction" && (
              <BulkInteractionForm listings={listings} onSaved={done} />
            )}
          </>
        )}
      </BottomDialogContent>
    </Dialog>
  );
}
