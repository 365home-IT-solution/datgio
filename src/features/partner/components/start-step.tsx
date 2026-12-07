"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AddressConfirmDialog } from "@/features/partner/components/address-confirm-dialog";
import { AddressSearchDialog } from "@/features/partner/components/address-search-dialog";
import { useDraftStore } from "@/features/partner/draft-store";
import { EMPTY_ADDRESS, formatAddress, type DraftAddress } from "@/features/partner/listing-draft";
import { geocodeAddress, type AddressSuggestion } from "@/services/geocoding/geocoding";

/**
 * Màn "Thiết lập bài đăng": bấm ô địa chỉ mở popup tìm kiếm (có gợi ý) → popup xác nhận từng ô → tự
 * ghim vị trí theo toạ độ tra được. Bước sau ("Ghim đã đúng vị trí chưa?") cho đối tác chỉnh lại ghim.
 */
export function StartStep() {
  const draftAddress = useDraftStore((state) => state.address);
  const position = useDraftStore((state) => state.position);
  const update = useDraftStore((state) => state.update);
  const next = useDraftStore((state) => state.next);
  const [searching, setSearching] = useState(false);
  const [looking, setLooking] = useState(false);
  const [confirming, setConfirming] = useState<DraftAddress | null>(null);
  // Địa chỉ + toạ độ lấy từ gợi ý; nếu đối tác không sửa gì thì khỏi tra lại
  const [resolved, setResolved] = useState<{ line: string; position: [number, number] } | null>(
    null,
  );

  const openConfirm = (address: DraftAddress) => {
    setSearching(false);
    setConfirming(address);
  };

  const select = async (text: string, suggestion?: AddressSuggestion) => {
    setLooking(true);
    try {
      const found = await geocodeAddress(text, suggestion?.key);
      const address: DraftAddress = found
        ? {
            ...EMPTY_ADDRESS,
            street: found.street,
            ward: found.ward,
            province: found.province,
            postalCode: found.postalCode,
          }
        : { ...EMPTY_ADDRESS, street: text };
      setResolved(found ? { line: formatAddress(address), position: found.position } : null);
      openConfirm(address);
    } catch {
      setResolved(null);
      openConfirm({ ...EMPTY_ADDRESS, street: text });
    } finally {
      setLooking(false);
    }
  };

  const confirm = async (address: DraftAddress) => {
    const line = formatAddress(address);
    let pinned = resolved?.line === line ? resolved.position : null;
    if (!pinned) {
      try {
        pinned = (await geocodeAddress(line))?.position ?? null;
      } catch {
        pinned = null;
      }
    }
    // Không tra được toạ độ: giữ ghim cũ (nếu có), đối tác tự ghim ở bước sau
    update({ address, position: pinned ?? position });
    setConfirming(null);
    next();
  };

  const hasDraft = formatAddress(draftAddress, false) !== "";

  return (
    <div className="mx-auto grid w-full max-w-[1600px] items-center gap-10 py-8 lg:min-h-[calc(100dvh-8rem)] lg:grid-cols-2 lg:gap-24 lg:py-0">
      <div className="flex flex-col items-center gap-8 text-center">
        <div className="flex flex-col gap-4">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-6xl xl:text-7xl">
            Thiết lập bài đăng datgio.vn
          </h1>
          <p className="mx-auto max-w-md text-lg text-balance text-muted-foreground">
            Tạo bài đăng tuyệt vời thật dễ dàng – hãy bắt đầu bằng địa chỉ của bạn.
          </p>
        </div>

        <div className="flex w-full max-w-md flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSearching(true)}
            aria-haspopup="dialog"
            className="h-14 w-full justify-start gap-3 rounded-full px-5 text-base font-normal text-muted-foreground"
          >
            <Search aria-hidden className="size-5 text-foreground" />
            Nhập địa chỉ của bạn
          </Button>
          {hasDraft && (
            <Button
              type="button"
              variant="link"
              onClick={() => {
                setResolved(position ? { line: formatAddress(draftAddress), position } : null);
                setConfirming(draftAddress);
              }}
              className="h-auto self-center px-0 text-center whitespace-normal underline"
            >
              Dùng địa chỉ đã lưu: {formatAddress(draftAddress, false)}
            </Button>
          )}
        </div>
      </div>

      <div className="relative aspect-[4/3] overflow-hidden rounded-[2.5rem] bg-muted lg:aspect-auto lg:h-[min(75dvh,760px)]">
        <Image
          src="/icons/minihouse.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 560px, 100vw"
          className="object-cover"
        />
      </div>

      <AddressSearchDialog
        open={searching}
        onOpenChange={setSearching}
        onSelect={select}
        onManual={() => {
          setResolved(null);
          openConfirm({ ...EMPTY_ADDRESS });
        }}
        busy={looking}
      />
      {confirming && (
        <AddressConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          initial={confirming}
          onConfirm={confirm}
          onBack={() => {
            setConfirming(null);
            setSearching(true);
          }}
        />
      )}
    </div>
  );
}
