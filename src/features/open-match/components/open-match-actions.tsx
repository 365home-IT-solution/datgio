"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  adminCancelOpenMatch,
  cancelOpenMatch,
  joinOpenMatch,
  leaveOpenMatch,
} from "@/features/open-match/actions";

/** Vào kèo, rời kèo hoặc (chủ kèo) huỷ kèo; huỷ cần bấm xác nhận lần hai */
export function OpenMatchActions({
  matchId,
  role,
  canJoin,
}: {
  matchId: number;
  role: "host" | "joined" | "other";
  canJoin: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  const run = async (work: () => Promise<{ ok: boolean; message?: string }>, back?: boolean) => {
    setBusy(true);
    setError("");
    const result = await work().catch(() => null);
    setBusy(false);
    setConfirm(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message ?? "Không thực hiện được.");
    if (back) router.replace(routes.openMatches);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {role === "other" && canJoin && (
          <Button
            type="button"
            className="h-11 rounded-xl px-6"
            disabled={busy}
            onClick={() => void run(() => joinOpenMatch(matchId))}
          >
            {busy && <LoaderCircle aria-hidden className="animate-spin" />}
            Vào kèo
          </Button>
        )}
        {role === "joined" && (
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl px-6"
            disabled={busy}
            onClick={() => void run(() => leaveOpenMatch(matchId))}
          >
            {busy && <LoaderCircle aria-hidden className="animate-spin" />}
            Rời kèo
          </Button>
        )}
        {role === "host" && canJoin && (
          <Button
            type="button"
            variant={confirm ? "destructive" : "outline"}
            className="h-11 rounded-xl px-6"
            disabled={busy}
            onClick={() =>
              confirm ? void run(() => cancelOpenMatch(matchId), true) : setConfirm(true)
            }
          >
            {confirm ? "Xác nhận huỷ kèo" : "Huỷ kèo"}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Nút huỷ kèo của admin (kèo đang mở hoặc đã đủ người) */
export function AdminCancelOpenMatch({ matchId }: { matchId: number }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  const cancel = async () => {
    setBusy(true);
    setError("");
    const result = await adminCancelOpenMatch(matchId).catch(() => null);
    setBusy(false);
    setConfirm(false);
    if (!result) return setError("Không huỷ được. Vui lòng thử lại.");
    if (!result.ok) setError(result.message);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant={confirm ? "destructive" : "outline"}
        className="h-11 rounded-full px-5"
        disabled={busy}
        onClick={() => (confirm ? void cancel() : setConfirm(true))}
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        {confirm ? "Xác nhận huỷ kèo" : "Huỷ kèo"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
