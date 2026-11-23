"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";
import { buildSearchUrl, dateSummary, guestsLabel, locationLabel } from "../search-params";
import { selectCriteria, useSearchStore } from "../search-store";
import { BookingModeTabs } from "./booking-mode-tabs";
import { DatePanel } from "./date-panel";
import { GuestsPanel } from "./guests-panel";
import { LocationPanel } from "./location-panel";

type Step = "location" | "date" | "guests";

function SearchStep({
  title,
  value,
  open,
  onOpen,
  children,
}: {
  title: string;
  /** Giá trị đang chọn, hiện ở hàng thu gọn */
  value: string;
  open: boolean;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  if (open) {
    return (
      <section className="shrink-0 rounded-3xl bg-card p-5 shadow-[0_2px_12px_rgb(0_0_0/0.08)]">
        <h2 className="text-[22px] font-bold">{title}</h2>
        <div className="mt-4">{children}</div>
      </section>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onOpen}
      className="h-auto w-full shrink-0 justify-between rounded-2xl bg-card px-5 py-4 text-sm font-normal shadow-[0_1px_4px_rgb(0_0_0/0.06)] hover:bg-card"
    >
      <span className="text-muted-foreground">{title}</span>
      <span className="truncate font-semibold">{value}</span>
    </Button>
  );
}

/**
 * Tìm kiếm trên màn hình nhỏ: nút trong header mở khung trượt gần hết màn hình, đi từng bước
 * Địa điểm → Thời gian → Khách; bước đang mở là thẻ lớn, các bước khác thu thành hàng gọn.
 * `stacked`: nút hai dòng (khu vực / thời gian · khách), dùng ở thanh trên trang kết quả.
 */
export function SearchMobile({
  className,
  stacked = false,
}: {
  className?: string;
  stacked?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("location");
  const criteria = useSearchStore(useShallow(selectCriteria));
  const reset = useSearchStore((state) => state.reset);
  const summary = [locationLabel(criteria), dateSummary(criteria), guestsLabel(criteria)]
    .filter(Boolean)
    .join(" · ");

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) setStep("location");
        setOpen(next);
      }}
    >
      <DrawerTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={cn(
            "h-12 min-w-0 gap-2 rounded-full border-border bg-card bg-clip-border px-4 font-semibold shadow-[0_1px_2px_rgb(0_0_0/0.08),0_4px_12px_rgb(0_0_0/0.05)] hover:bg-card active:translate-y-0 dark:hover:bg-card",
            className,
          )}
        >
          {stacked ? (
            <span className="flex min-w-0 flex-col items-center leading-tight">
              <span className="max-w-full truncate text-sm font-semibold">
                Chỗ ở tại {locationLabel(criteria) ?? "mọi khu vực"}
              </span>
              <span className="max-w-full truncate text-xs font-normal text-muted-foreground">
                {dateSummary(criteria) ?? "Thời gian bất kỳ"} ·{" "}
                {guestsLabel(criteria) ?? "Thêm khách"}
              </span>
            </span>
          ) : (
            <>
              <Search aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
              <span className="truncate">{summary || "Bắt đầu tìm kiếm"}</span>
            </>
          )}
        </Button>
      </DrawerTrigger>
      {/* Render qua portal (ngoài layout công khai) nên phải tự gắn font. Nền xám, gần hết màn hình */}
      <DrawerContent
        className={cn(
          brandFont.className,
          "bg-muted data-[vaul-drawer-direction=bottom]:h-[96dvh] data-[vaul-drawer-direction=bottom]:max-h-none data-[vaul-drawer-direction=bottom]:rounded-t-3xl",
        )}
      >
        <DrawerTitle className="sr-only">Tìm chỗ ở</DrawerTitle>
        <DrawerDescription className="sr-only">
          Chọn hình thức, khu vực, thời gian và số khách rồi bấm Tìm kiếm.
        </DrawerDescription>

        <div className="relative flex shrink-0 justify-center px-14 pt-2">
          <BookingModeTabs layout="stacked" />
          <DrawerClose asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Đóng"
              className="absolute top-3 right-4 size-9 rounded-full bg-card shadow-sm"
            >
              <X aria-hidden />
            </Button>
          </DrawerClose>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pt-3 pb-4">
          <SearchStep
            title="Địa điểm"
            value={locationLabel(criteria) ?? "Bất kỳ"}
            open={step === "location"}
            onOpen={() => setStep("location")}
          >
            {/* Chọn xong khu vực thì sang bước thời gian */}
            <LocationPanel onSelect={() => setStep("date")} />
          </SearchStep>
          <SearchStep
            title="Thời gian"
            value={dateSummary(criteria) ?? "Thêm ngày"}
            open={step === "date"}
            onOpen={() => setStep("date")}
          >
            <DatePanel fill />
          </SearchStep>
          <SearchStep
            title="Khách"
            value={guestsLabel(criteria) ?? "Thêm khách"}
            open={step === "guests"}
            onOpen={() => setStep("guests")}
          >
            <GuestsPanel />
          </SearchStep>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-4 border-t bg-background px-5 py-3">
          {step === "date" ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep("guests")}
                className="h-12 rounded-full px-2 font-semibold underline underline-offset-4 hover:bg-transparent"
              >
                Bỏ qua
              </Button>
              <Button
                type="button"
                onClick={() => setStep("guests")}
                className="h-12 rounded-full px-7 text-base font-semibold"
              >
                Tiếp theo
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  reset();
                  setStep("location");
                }}
                className="h-12 rounded-full px-2 font-semibold underline underline-offset-4 hover:bg-transparent"
              >
                Xóa tất cả
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(buildSearchUrl(criteria));
                }}
                className="h-12 gap-2 rounded-full px-6 text-base font-semibold active:translate-y-0"
              >
                <Search aria-hidden className="size-4" strokeWidth={3} />
                Tìm kiếm
              </Button>
            </>
          )}
        </footer>
      </DrawerContent>
    </Drawer>
  );
}
