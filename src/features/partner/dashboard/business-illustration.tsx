import Image from "next/image";
import { cn } from "@/lib/utils";

/** Ảnh minh hoạ "Thông tin doanh nghiệp" (chiếc cặp, nền trong suốt). */
export function BusinessIllustration({ size, className }: { size: number; className?: string }) {
  return (
    <Image
      src="/icons/business-info.png"
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
    />
  );
}
