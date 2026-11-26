"use client";

import { Brush, Check, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { setCourtCleaning } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

/** Nút của một sân chơi: "Đã dọn" khi đang cần dọn, "Cần dọn" khi đã sạch */
export function CourtCleaningToggle({
  unitId,
  unitName,
  dirty,
}: {
  unitId: number;
  unitName: string;
  dirty: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const change = async () => {
    setPending(true);
    setError("");
    const result = await setCourtCleaning(unitId, dirty ? "clean" : "dirty").catch(() => null);
    setPending(false);
    if (!result) setError("Không thực hiện được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1 md:items-start">
      <Button
        type="button"
        variant={dirty ? "default" : "outline"}
        disabled={pending}
        aria-label={dirty ? `Đã dọn ${unitName}` : `Đánh dấu ${unitName} cần dọn`}
        onClick={() => void change()}
        className="h-9 rounded-full px-4 text-sm"
      >
        {pending ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : dirty ? (
          <Check aria-hidden />
        ) : (
          <Brush aria-hidden />
        )}
        {dirty ? "Đã dọn" : "Cần dọn"}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
