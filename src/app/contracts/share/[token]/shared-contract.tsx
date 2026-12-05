"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/features/admin/components/form-fields";
import type { ContractPublicView } from "@/types/admin";
import { openSharedContract } from "../../actions";
import { ContractBody } from "../../contract-body";

/** Mở hợp đồng chia sẻ khi bấm nút, để mỗi lượt xem chỉ tính một lần (không tính khi trình duyệt tải trước) */
export function SharedContract({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [view, setView] = useState<ContractPublicView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (view) return <ContractBody view={view} />;
  return (
    <form
      className="flex flex-col gap-4 rounded-xl border p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        const result = await openSharedContract(token, password).catch(() => null);
        setBusy(false);
        if (result?.ok) setView(result.data);
        else setError(result && !result.ok ? result.message : "Không mở được hợp đồng.");
      }}
    >
      <h1 className="text-lg font-semibold">Xem hợp đồng</h1>
      <TextField
        label="Mật khẩu (nếu có)"
        type="password"
        value={password}
        onChange={setPassword}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy}
        className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Xem hợp đồng
      </Button>
    </form>
  );
}
