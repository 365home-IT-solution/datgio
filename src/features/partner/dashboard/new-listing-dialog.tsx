"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { routes } from "@/constants/routes";
import { PropertyTypeCards } from "@/features/partner/components/property-type-cards";
import { QUICK_PROPERTY_TYPES } from "@/features/partner/listing-draft";
import { BottomDialogContent } from "@/features/partner/dashboard/bottom-dialog";
import { useDraftStore } from "@/features/partner/draft-store";
import { isAddressComplete, type PropertyType } from "@/features/partner/listing-draft";

/**
 * Nút "+" tạo bài đăng: chọn loại hình (Homestay / Khách sạn) rồi chuyển sang trình đăng chỗ ở. Nếu đang
 * có bài tạo dở thì tiếp tục bài đó (chỉ đổi loại hình), không xoá dữ liệu đã nhập.
 */
export function NewListingDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<PropertyType | null>(null);
  const hasDraft = useDraftStore((state) => isAddressComplete(state.address));
  const update = useDraftStore((state) => state.update);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setPicked(null);
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="rounded-full"
          aria-label="Tạo bài đăng mới"
        >
          <Plus />
        </Button>
      </DialogTrigger>
      <BottomDialogContent
        title="Bạn muốn đăng loại chỗ ở nào?"
        wide
        footer={
          <Button
            type="button"
            className="h-12 w-full rounded-xl bg-foreground px-6 text-base text-background transition-colors duration-200 hover:bg-foreground/90 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 sm:w-auto"
            disabled={picked === null}
            onClick={() => {
              if (!picked) return;
              update({ propertyType: picked });
              router.push(routes.partner);
            }}
          >
            Tiếp theo
          </Button>
        }
      >
        <PropertyTypeCards value={picked} onChange={setPicked} types={QUICK_PROPERTY_TYPES} />
        {hasDraft && (
          <p className="mt-4 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
            Bạn đang có một bài đăng tạo dở. Bấm Tiếp theo để làm tiếp bài đó với loại hình vừa
            chọn.
          </p>
        )}
      </BottomDialogContent>
    </Dialog>
  );
}
