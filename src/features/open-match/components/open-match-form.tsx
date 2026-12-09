"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { createOpenMatch } from "@/features/open-match/actions";
import { SKILL_LABELS } from "@/types/open-match";

const INPUT = "h-11 w-full rounded-xl border bg-background px-3 text-sm";

const levelOptions = (
  <>
    <option value="">Không giới hạn</option>
    {Object.entries(SKILL_LABELS).map(([value, label]) => (
      <option key={value} value={value}>
        {label}
      </option>
    ))}
  </>
);

/** Form mở kèo từ một đơn đã thanh toán: số người cần thêm, trình độ, giá dự kiến mỗi người, ghi chú */
export function OpenMatchForm({ bookingId }: { bookingId: number }) {
  const router = useRouter();
  const [players, setPlayers] = useState("1");
  const [minLevel, setMinLevel] = useState("");
  const [maxLevel, setMaxLevel] = useState("");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const needed = Number(players);
    if (!Number.isInteger(needed) || needed < 1 || needed > 50) {
      return setError("Số người cần thêm từ 1 đến 50.");
    }
    const priceText = price.trim().replace(/[.\s]/g, "");
    const pricePerPlayer = priceText === "" ? null : Number(priceText);
    if (pricePerPlayer !== null && (!Number.isInteger(pricePerPlayer) || pricePerPlayer < 0)) {
      return setError("Giá mỗi người là số nguyên không âm, ví dụ 50000.");
    }
    setSaving(true);
    setError("");
    const result = await createOpenMatch({
      bookingId,
      playersNeeded: needed,
      minSkillLevel: minLevel || null,
      maxSkillLevel: maxLevel || null,
      pricePerPlayer,
      note: note.trim() || null,
      bankBin: null,
      bankAccountNumber: null,
      bankAccountHolder: null,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không mở được kèo. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.replace(routes.openMatch(result.data.id));
  };

  return (
    <form
      className="mt-6 flex max-w-xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Cần thêm bao nhiêu người</span>
        <input
          className={INPUT}
          inputMode="numeric"
          value={players}
          onChange={(event) => setPlayers(event.target.value)}
        />
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Trình độ thấp nhất</span>
          <select
            className={INPUT}
            value={minLevel}
            onChange={(event) => setMinLevel(event.target.value)}
          >
            {levelOptions}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Trình độ cao nhất</span>
          <select
            className={INPUT}
            value={maxLevel}
            onChange={(event) => setMaxLevel(event.target.value)}
          >
            {levelOptions}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Giá dự kiến mỗi người (không bắt buộc)</span>
        <input
          className={INPUT}
          inputMode="numeric"
          placeholder="50000"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        <span className="text-xs text-muted-foreground">
          Chỉ để người chơi tham khảo, hệ thống không thu tiền thay bạn.
        </span>
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Ghi chú</span>
        <textarea
          className="min-h-24 w-full rounded-xl border bg-background px-3 py-2 text-sm"
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={saving} className="h-11 rounded-xl px-6">
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Mở kèo
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-xl px-6"
          onClick={() => router.push(routes.account)}
        >
          Huỷ
        </Button>
      </div>
    </form>
  );
}
