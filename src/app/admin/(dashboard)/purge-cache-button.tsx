"use client";

import { useState, useTransition } from "react";
import { Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { purgeWordPressCache } from "../actions";

export function PurgeCacheButton() {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await purgeWordPressCache();
          setDone(true);
        })
      }
    >
      {done && !pending ? <Check /> : <RefreshCw className={pending ? "animate-spin" : ""} />}
      {pending ? "Đang xoá…" : done ? "Đã xoá cache" : "Xoá cache WordPress"}
    </Button>
  );
}
