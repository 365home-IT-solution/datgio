"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAX_GUESTS, ROOM_TYPES } from "../search-params";
import { useSearchStore, type GuestKind } from "../search-store";

const GUEST_ROWS: { kind: GuestKind; label: string; hint: string }[] = [
  { kind: "adults", label: "Người lớn", hint: "Từ 13 tuổi trở lên" },
  { kind: "children", label: "Trẻ em", hint: "Độ tuổi 2 – 12" },
  { kind: "infants", label: "Em bé", hint: "Dưới 2 tuổi" },
];

const STEP_BUTTON =
  "size-8 rounded-full border-muted-foreground/40 bg-clip-border text-foreground transition-colors duration-200 hover:bg-transparent enabled:hover:border-primary enabled:hover:text-primary disabled:border-transparent disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 dark:hover:bg-transparent";

function GuestRow({ kind, label, hint }: (typeof GUEST_ROWS)[number]) {
  const count = useSearchStore((state) => state[kind]);
  const setGuestCount = useSearchStore((state) => state.setGuestCount);

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="text-base font-medium">{label}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={count <= 0}
          onClick={() => setGuestCount(kind, count - 1)}
          className={STEP_BUTTON}
        >
          <Minus aria-hidden className="size-3.5" />
        </Button>
        <span aria-live="polite" className="w-5 text-center text-sm tabular-nums">
          {count}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Tăng ${label.toLowerCase()}`}
          disabled={count >= MAX_GUESTS}
          onClick={() => setGuestCount(kind, count + 1)}
          className={STEP_BUTTON}
        >
          <Plus aria-hidden className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-10 rounded-full border-border bg-clip-border px-4 font-normal transition-colors duration-200",
        selected
          ? "border-primary bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground dark:hover:bg-primary"
          : "hover:border-primary hover:bg-transparent dark:hover:bg-transparent",
      )}
    >
      {children}
    </Button>
  );
}

/** Chọn số người lớn, trẻ em, em bé và loại chỗ ở. */
export function GuestsPanel() {
  const roomType = useSearchStore((state) => state.roomType);
  const setRoomType = useSearchStore((state) => state.setRoomType);

  return (
    <div className="flex flex-col">
      <div className="divide-y">
        {GUEST_ROWS.map((row) => (
          <GuestRow key={row.kind} {...row} />
        ))}
      </div>
      <fieldset className="border-t pt-4">
        <legend className="sr-only">Loại chỗ ở</legend>
        <p aria-hidden className="mb-2 text-base font-medium">
          Loại chỗ ở
        </p>
        <div className="flex flex-wrap gap-2">
          {ROOM_TYPES.map((type) => (
            <Chip
              key={type.value}
              selected={roomType === type.value}
              onClick={() => setRoomType(type.value)}
            >
              {type.label}
            </Chip>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
