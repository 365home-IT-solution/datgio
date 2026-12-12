"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Mở hộp thoại in của trình duyệt; ẩn khi in */
export function PrintButton({ label = "In nhãn" }: { label?: string }) {
  return (
    <Button
      type="button"
      className="h-11 rounded-full px-6 print:hidden"
      onClick={() => window.print()}
    >
      <Printer aria-hidden />
      {label}
    </Button>
  );
}
