"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toAmount, toDecimal } from "@/features/admin/format";
import type { CancellationTier } from "@/types/admin";
import { SwitchRow, TextField } from "./form-fields";

/** Một mốc đang soạn: giá trị là chuỗi như trong ô nhập; `key` chỉ để React nhận diện dòng */
export type TierDraft = { key: string; hours: string; percent: string };

/** Mức hoàn mặc định khi chi nhánh chưa cấu hình mốc (như backend) */
export const DEFAULT_REFUND_PERCENT = 70;

let counter = 0;
export const newTierKey = () => `tier-${++counter}`;

export const tiersToDraft = (tiers: CancellationTier[] | null): TierDraft[] =>
  (tiers ?? []).map((tier) => ({
    key: newTierKey(),
    hours: String(tier.hoursBefore),
    percent: String(tier.refundPercent),
  }));

/**
 * Chuỗi nhập → mốc gửi backend, hoặc thông báo lỗi tiếng Việt. Mốc trùng số giờ và giá trị ngoài khoảng bị từ chối
 * (backend kiểm tra lại).
 */
export function draftToTiers(
  drafts: TierDraft[],
): { ok: true; tiers: CancellationTier[] } | { ok: false; message: string } {
  if (drafts.length === 0)
    return { ok: false, message: "Thêm ít nhất một mốc hoặc dùng mức mặc định." };
  const tiers: CancellationTier[] = [];
  for (const draft of drafts) {
    const hours = toDecimal(draft.hours);
    const percent = toAmount(draft.percent);
    if (hours === null || Number.isNaN(hours) || hours < 0 || hours > 720) {
      return { ok: false, message: "Số giờ của mốc huỷ phải từ 0 đến 720." };
    }
    if (percent === null || !Number.isInteger(percent) || percent < 0 || percent > 100) {
      return { ok: false, message: "Phần trăm hoàn của mốc huỷ phải từ 0 đến 100." };
    }
    tiers.push({ hoursBefore: hours, refundPercent: percent });
  }
  if (new Set(tiers.map((tier) => tier.hoursBefore)).size !== tiers.length) {
    return { ok: false, message: "Có hai mốc huỷ trùng số giờ." };
  }
  return { ok: true, tiers };
}

/**
 * Chính sách huỷ của chi nhánh: bật thì nhập các mốc "huỷ trước X giờ hoàn Y%". Khi khách huỷ, hệ thống chọn mốc có
 * số giờ lớn nhất mà thời gian còn lại tới giờ chơi đầu tiên vẫn đạt; huỷ muộn hơn mọi mốc thì không hoàn tiền.
 * Tắt thì dùng mức mặc định 70%.
 */
export function CancellationTiersEditor({
  custom,
  onCustomChange,
  tiers,
  onChange,
}: {
  custom: boolean;
  onCustomChange: (custom: boolean) => void;
  tiers: TierDraft[];
  onChange: (tiers: TierDraft[]) => void;
}) {
  const update = (key: string, patch: Partial<TierDraft>) =>
    onChange(tiers.map((tier) => (tier.key === key ? { ...tier, ...patch } : tier)));

  return (
    <div className="flex flex-col gap-5">
      <SwitchRow
        label="Dùng mốc hoàn tiền riêng"
        description={`Tắt thì khách huỷ được hoàn ${DEFAULT_REFUND_PERCENT}% số đã thanh toán, bất kể huỷ lúc nào.`}
        checked={custom}
        onCheckedChange={(next) => {
          onCustomChange(next);
          if (next && tiers.length === 0) {
            onChange([
              { key: newTierKey(), hours: "24", percent: "100" },
              { key: newTierKey(), hours: "6", percent: "50" },
            ]);
          }
        }}
      />
      {custom && (
        <>
          <ul className="flex flex-col gap-3">
            {tiers.map((tier) => (
              <li key={tier.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
                <TextField
                  label="Huỷ trước"
                  suffix="giờ"
                  inputMode="decimal"
                  value={tier.hours}
                  onChange={(hours) => update(tier.key, { hours })}
                />
                <TextField
                  label="Hoàn"
                  suffix="%"
                  inputMode="numeric"
                  value={tier.percent}
                  onChange={(percent) => update(tier.key, { percent })}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Xoá mốc"
                  onClick={() => onChange(tiers.filter((item) => item.key !== tier.key))}
                  className="size-12 rounded-xl"
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            disabled={tiers.length >= 10}
            onClick={() => onChange([...tiers, { key: newTierKey(), hours: "", percent: "" }])}
            className="h-11 w-fit rounded-full px-5 text-sm"
          >
            <Plus aria-hidden />
            Thêm mốc
          </Button>
          <p className="text-sm text-muted-foreground">
            Ví dụ: huỷ trước 24 giờ hoàn 100%, trước 6 giờ hoàn 50%. Huỷ muộn hơn 6 giờ thì không
            hoàn tiền.
          </p>
        </>
      )}
    </div>
  );
}
