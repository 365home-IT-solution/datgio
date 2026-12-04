"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  cancelTeamRequest,
  createTeam,
  joinTeam,
  respondTeamInvite,
} from "@/features/team/actions";

const INPUT = "h-10 w-full rounded-xl border bg-background px-3 text-sm";

/** Tạo nhóm mới (người tạo là trưởng nhóm) và xin vào nhóm bằng mã (như hai tab của app 365sport) */
export function TeamHubForms() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const create = async () => {
    if (name.trim().length < 2) return setError("Tên nhóm tối thiểu 2 ký tự.");
    setBusy("create");
    setError("");
    setNotice("");
    const result = await createTeam({
      name: name.trim(),
      description: description.trim() || null,
    }).catch(() => null);
    setBusy(null);
    if (!result) return setError("Không tạo được nhóm. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.push(routes.team(result.data.code));
  };

  const join = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 8) return setError("Mã nhóm gồm 8 ký tự.");
    setBusy("join");
    setError("");
    setNotice("");
    const result = await joinTeam(code).catch(() => null);
    setBusy(null);
    if (!result) return setError("Không gửi được yêu cầu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setJoinCode("");
    if (result.data.status === "approved") return router.push(routes.team(code));
    setNotice("Đã gửi yêu cầu, chờ trưởng nhóm duyệt.");
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form
        className="flex flex-col gap-3 rounded-2xl border p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <h2 className="font-semibold">Tạo nhóm</h2>
        <input
          className={INPUT}
          placeholder="Tên nhóm"
          aria-label="Tên nhóm"
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <input
          className={INPUT}
          placeholder="Mô tả (không bắt buộc)"
          aria-label="Mô tả nhóm"
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Button type="submit" className="h-10 rounded-xl" disabled={busy !== null}>
          {busy === "create" && <LoaderCircle aria-hidden className="animate-spin" />}
          Tạo nhóm
        </Button>
      </form>

      <form
        className="flex flex-col gap-3 rounded-2xl border p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void join();
        }}
      >
        <h2 className="font-semibold">Vào nhóm bằng mã</h2>
        <input
          className={`${INPUT} tracking-widest uppercase`}
          placeholder="Mã nhóm 8 ký tự"
          aria-label="Mã nhóm"
          maxLength={8}
          value={joinCode}
          onChange={(event) => setJoinCode(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Trưởng nhóm duyệt yêu cầu của bạn. Nếu bạn đang được mời thì vào nhóm ngay.
        </p>
        <Button
          type="submit"
          variant="outline"
          className="h-10 rounded-xl"
          disabled={busy !== null}
        >
          {busy === "join" && <LoaderCircle aria-hidden className="animate-spin" />}
          Xin vào nhóm
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive md:col-span-2">
          {error}
        </p>
      )}
      {notice && <p className="text-sm text-primary md:col-span-2">{notice}</p>}
    </div>
  );
}

/** Trả lời lời mời hoặc rút yêu cầu ở trang danh sách nhóm */
export function TeamPendingActions({ code, kind }: { code: string; kind: "pending" | "invited" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (
    work: () => Promise<{ ok: boolean; message?: string }>,
    openTeam?: boolean,
  ) => {
    setBusy(true);
    setError("");
    const result = await work().catch(() => null);
    setBusy(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message ?? "Không thực hiện được.");
    if (openTeam) router.push(routes.team(code));
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        {kind === "invited" ? (
          <>
            <Button
              type="button"
              size="sm"
              className="rounded-xl"
              disabled={busy}
              onClick={() => void run(() => respondTeamInvite(code, "accept"), true)}
            >
              Đồng ý
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl"
              disabled={busy}
              onClick={() => void run(() => respondTeamInvite(code, "decline"))}
            >
              Từ chối
            </Button>
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl"
            disabled={busy}
            onClick={() => void run(() => cancelTeamRequest(code))}
          >
            Rút yêu cầu
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Nút xin vào nhóm ở trang nhóm mở từ mã mời */
export function TeamJoinButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const join = async () => {
    setBusy(true);
    setError("");
    const result = await joinTeam(code).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không gửi được yêu cầu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.refresh();
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        className="h-11 rounded-xl px-6"
        disabled={busy}
        onClick={() => void join()}
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Xin vào nhóm
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
