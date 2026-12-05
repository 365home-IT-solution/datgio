"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TextField } from "@/features/admin/components/form-fields";
import { signContract } from "../../actions";

export function SignForm({ token, defaultName }: { token: string; defaultName: string }) {
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signed, setSigned] = useState(false);

  if (signed) return <p className="rounded-xl border p-4 text-sm">Đã ký hợp đồng. Cảm ơn bạn.</p>;
  return (
    <form
      className="flex flex-col gap-4 rounded-xl border p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const result = await signContract(token, name, agree).catch(() => null);
        setBusy(false);
        if (result?.ok) setSigned(true);
        else setError(result && !result.ok ? result.message : "Không ký được. Vui lòng thử lại.");
      }}
    >
      <TextField label="Họ tên người ký" value={name} onChange={setName} />
      <label className="flex items-start gap-2 text-sm">
        <Checkbox checked={agree} onCheckedChange={(value) => setAgree(value === true)} />
        Tôi đã đọc và đồng ý với toàn bộ nội dung hợp đồng trên.
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy || !agree}
        className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Xác nhận ký
      </Button>
    </form>
  );
}
