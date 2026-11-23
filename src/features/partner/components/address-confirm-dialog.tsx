"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatAddress,
  isAddressComplete,
  type DraftAddress,
} from "@/features/partner/listing-draft";
import { AddressBackButton } from "@/features/partner/components/address-search-dialog";
import { DIALOG_MOTION } from "@/features/partner/dashboard/bottom-dialog";
import { cn } from "@/lib/utils";

const FIELDS: {
  id: keyof DraftAddress;
  label: string;
  optional?: boolean;
  autoComplete?: string;
}[] = [
  { id: "unit", label: "Căn hộ, tầng... (nếu có)", optional: true },
  { id: "building", label: "Tên toà nhà / chỗ ở (nếu có)", optional: true },
  { id: "street", label: "Số nhà, tên đường", autoComplete: "address-line1" },
  { id: "ward", label: "Phường/xã", autoComplete: "address-level3" },
  { id: "province", label: "Tỉnh/thành phố", autoComplete: "address-level1" },
  { id: "postalCode", label: "Mã bưu điện (nếu có)", optional: true, autoComplete: "postal-code" },
];

/**
 * Xác nhận địa chỉ: các ô đã điền sẵn từ gợi ý, đối tác sửa lại cho đúng. Khung ô liền nhau kiểu
 * nhãn nổi (nhãn nhỏ phía trên giá trị) để cả biểu mẫu gọn trong một màn hình điện thoại.
 */
export function AddressConfirmDialog({
  open,
  onOpenChange,
  initial,
  onConfirm,
  onBack,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: DraftAddress;
  /** Trả về khi đã tra toạ độ xong (có thể lâu vài trăm ms) */
  onConfirm: (address: DraftAddress) => Promise<void>;
  /** Quay lại popup tìm kiếm địa chỉ */
  onBack?: () => void;
}) {
  const [address, setAddress] = useState(initial);
  const [pending, setPending] = useState(false);
  const [touched, setTouched] = useState(false);
  const complete = isAddressComplete(address);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!complete) return;
    setPending(true);
    try {
      await onConfirm(address);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[92dvh] gap-5 overflow-y-auto rounded-3xl p-5 sm:max-w-lg sm:p-6",
          DIALOG_MOTION,
        )}
      >
        {onBack && <AddressBackButton onClick={onBack} />}
        <DialogHeader className="text-center sm:text-center">
          <DialogTitle className="text-xl">Xác nhận địa chỉ của bạn</DialogTitle>
          <DialogDescription>
            Địa chỉ chỉ được chia sẻ với khách sau khi họ đặt phòng thành công.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col overflow-hidden rounded-xl border">
            <div className="border-b px-4 py-2.5">
              <p className="text-xs text-muted-foreground">Quốc gia/khu vực</p>
              <p>Việt Nam</p>
            </div>
            {FIELDS.map((field, index) => {
              const id = `address-${field.id}`;
              const invalid = touched && !field.optional && address[field.id].trim() === "";
              return (
                <label
                  key={field.id}
                  htmlFor={id}
                  className={cn(
                    "relative flex cursor-text flex-col px-4 py-2 focus-within:z-10 focus-within:ring-2 focus-within:ring-foreground",
                    index < FIELDS.length - 1 && "border-b",
                    invalid && "bg-destructive/5 ring-2 ring-destructive ring-inset",
                  )}
                >
                  <span
                    className={cn("text-xs text-muted-foreground", invalid && "text-destructive")}
                  >
                    {field.label}
                    {invalid && " — bắt buộc"}
                  </span>
                  <input
                    id={id}
                    value={address[field.id]}
                    onChange={(event) => setAddress({ ...address, [field.id]: event.target.value })}
                    autoComplete={field.autoComplete}
                    aria-invalid={invalid || undefined}
                    className="bg-transparent text-base outline-none"
                  />
                </label>
              );
            })}
          </div>

          {complete && <p className="text-sm text-muted-foreground">{formatAddress(address)}</p>}

          <Button type="submit" size="lg" disabled={pending} className="h-12 text-base">
            {pending && <Loader2 className="animate-spin" />}
            Tiếp theo
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
