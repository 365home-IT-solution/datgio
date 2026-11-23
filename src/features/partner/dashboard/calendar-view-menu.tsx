"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type CalendarViewOption<T extends string> = { id: T; label: string; icon: LucideIcon };

/** Menu đổi kiểu xem lịch (Danh sách / Tháng / Năm...). `compact`: nút tròn chỉ có biểu tượng. */
export function CalendarViewMenu<T extends string>({
  options,
  value,
  onChange,
  compact,
  className,
}: {
  options: CalendarViewOption<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  className?: string;
}) {
  const current = options.find((option) => option.id === value) ?? options[0];
  const Icon = current.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <Button
            type="button"
            variant="secondary"
            size="icon-lg"
            aria-label={`Kiểu xem: ${current.label}`}
            className={cn("rounded-full", className)}
          >
            <Icon />
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            aria-label={`Kiểu xem: ${current.label}`}
            className={cn("h-10 rounded-full px-4", className)}
          >
            {current.label}
            <ChevronDown />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-2xl p-2">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.id}
              value={option.id}
              className="h-11 justify-between rounded-xl text-base data-[state=checked]:font-semibold"
            >
              {option.label}
              <option.icon aria-hidden />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
