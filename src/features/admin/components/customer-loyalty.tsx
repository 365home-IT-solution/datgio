"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { adjustCustomerPoints, assignCustomerTier } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import type { MembershipTier } from "@/types/admin";
import { SelectField, TextField } from "./form-fields";

/** Gán hạng thành viên tay cho khách (ghi nhật ký và phát mã của hạng) */
export function CustomerTierForm({
  customerId,
  current,
  tiers,
}: {
  customerId: string;
  current: number | null;
  tiers: MembershipTier[];
}) {
  const [tierId, setTierId] = useState(current === null ? "" : String(current));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async () => {
    if (!tierId) return;
    setPending(true);
    setMessage("");
    const result = await assignCustomerTier(customerId, Number(tierId)).catch(() => null);
    setPending(false);
    setMessage(!result ? "Không thực hiện được." : result.ok ? "Đã đổi hạng." : result.message);
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <SelectField
        label="Hạng thành viên"
        value={tierId}
        onChange={setTierId}
        options={tiers.map((tier) => ({ value: String(tier.id), label: tier.name }))}
      />
      <Button
        type="submit"
        disabled={pending || !tierId || tierId === String(current)}
        className="h-10 rounded-full"
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Đổi hạng
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </form>
  );
}

/** Cộng hoặc trừ điểm thưởng của khách kèm lý do */
export function CustomerPointsForm({ customerId }: { customerId: string }) {
  const [points, setPoints] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async () => {
    setPending(true);
    setMessage("");
    const result = await adjustCustomerPoints(customerId, {
      points: Number(points),
      note: note.trim(),
    }).catch(() => null);
    setPending(false);
    if (result?.ok) {
      setPoints("");
      setNote("");
      setMessage(`Đã cập nhật. Số dư mới: ${result.data.balance} điểm.`);
    } else {
      setMessage(result ? result.message : "Không thực hiện được.");
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField
        label="Số điểm (âm để trừ)"
        inputMode="numeric"
        value={points}
        onChange={(next) => setPoints(next.replace(/(?!^-)[^\d]/g, ""))}
      />
      <TextField label="Lý do" value={note} onChange={setNote} maxLength={255} />
      <Button
        type="submit"
        disabled={pending || !Number(points) || !note.trim()}
        className="h-10 rounded-full"
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Cập nhật điểm
      </Button>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
    </form>
  );
}
