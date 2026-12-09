"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  closeFund,
  contributeFund,
  decideFundContribution,
  decideFundMember,
  joinFund,
} from "@/features/fund/actions";
import type { FundContribution, FundMember } from "@/types/fund";

const money = (value: number) => `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;
const when = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));

const CONTRIBUTION_STATUS = {
  pending: "Chờ trưởng nhóm xác nhận",
  confirmed: "Đã xác nhận",
  rejected: "Bị từ chối",
} as const;

type Outcome = { ok: boolean; message?: string };

function useRunner() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const run = async (key: string, work: () => Promise<Outcome>) => {
    setBusy(key);
    setError("");
    const result = await work().catch(() => null);
    setBusy(null);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message ?? "Không thực hiện được.");
      return false;
    }
    return true;
  };
  return { busy, error, run };
}

/** Người chưa vào quỹ: xin tham gia, chờ trưởng nhóm duyệt */
export function FundJoin({ code, status }: { code: string; status: string | null }) {
  const { busy, error, run } = useRunner();
  if (status === "pending") {
    return <p className="text-sm text-muted-foreground">Đã gửi yêu cầu, chờ trưởng nhóm duyệt.</p>;
  }
  if (status === "rejected") {
    return (
      <p className="text-sm text-muted-foreground">
        Trưởng nhóm đã từ chối yêu cầu tham gia của bạn.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        className="h-10 self-start rounded-xl"
        disabled={busy !== null}
        onClick={() => void run("join", () => joinFund(code))}
      >
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Xin tham gia quỹ
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Thành viên đã duyệt: chuyển khoản theo QR rồi gửi số tiền và ảnh biên lai */
export function ContributeForm({ code }: { code: string }) {
  const { busy, error, run } = useRunner();
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [done, setDone] = useState(false);
  const [local, setLocal] = useState("");

  const submit = async () => {
    const value = Number(amount.replace(/[^\d]/g, ""));
    if (!value || value < 1000) return setLocal("Số tiền tối thiểu 1.000 đ.");
    if (!file) return setLocal("Chọn ảnh biên lai chuyển khoản.");
    setLocal("");
    const form = new FormData();
    form.append("code", code);
    form.append("amount", String(value));
    form.append("file", file);
    if (await run("contribute", () => contributeFund(form))) {
      setDone(true);
      setAmount("");
      setFile(null);
    }
  };

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h3 className="font-semibold">Gửi biên lai góp quỹ</h3>
      <input
        className="h-10 rounded-xl border bg-background px-3 text-sm"
        aria-label="Số tiền đã chuyển"
        placeholder="Số tiền đã chuyển (đ)"
        inputMode="numeric"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <input
        className="text-sm"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Ảnh biên lai"
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
      />
      <Button type="submit" className="h-10 self-start rounded-xl" disabled={busy !== null}>
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Gửi biên lai
      </Button>
      {(local || error) && (
        <p role="alert" className="text-sm text-destructive">
          {local || error}
        </p>
      )}
      {done && <p className="text-sm text-muted-foreground">Đã gửi, chờ trưởng nhóm xác nhận.</p>}
    </form>
  );
}

/** Danh sách khoản góp; trưởng nhóm thấy của mọi người và xác nhận hoặc từ chối từng khoản */
export function ContributionList({
  code,
  items,
  isLeader,
  collecting,
}: {
  code: string;
  items: FundContribution[];
  isLeader: boolean;
  collecting: boolean;
}) {
  const { busy, error, run } = useRunner();
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Chưa có khoản góp nào.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y rounded-2xl border">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <span className="min-w-0">
              <span className="font-medium">
                {item.name} · {money(item.amount)}
              </span>
              <span className="block text-xs text-muted-foreground">
                {CONTRIBUTION_STATUS[item.status]} · {when(item.createdAt)}
              </span>
            </span>
            <span className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="rounded-xl">
                <a href={routes.fundReceipt(code, item.id)} target="_blank" rel="noreferrer">
                  Xem biên lai
                </a>
              </Button>
              {isLeader && item.status === "pending" && collecting && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(`c${item.id}`, () =>
                        decideFundContribution(code, item.id, "confirmed"),
                      )
                    }
                  >
                    Xác nhận
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-xl"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(`c${item.id}`, () =>
                        decideFundContribution(code, item.id, "rejected"),
                      )
                    }
                  >
                    Từ chối
                  </Button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const MEMBER_STATUS = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Đã từ chối",
} as const;

/** Trưởng nhóm: duyệt thành viên xin vào quỹ và đóng quỹ */
export function LeaderTools({
  code,
  members,
  collecting,
}: {
  code: string;
  members: FundMember[];
  collecting: boolean;
}) {
  const { busy, error, run } = useRunner();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {members.length > 0 && (
        <ul className="divide-y rounded-2xl border">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">{member.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {member.phone ?? ""} · {MEMBER_STATUS[member.status]}
                </span>
              </span>
              {collecting && member.status !== "approved" && (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(`m${member.id}`, () => decideFundMember(code, member.id, "approved"))
                    }
                  >
                    Duyệt
                  </Button>
                  {member.status === "pending" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(`m${member.id}`, () =>
                          decideFundMember(code, member.id, "rejected"),
                        )
                      }
                    >
                      Từ chối
                    </Button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {collecting && (
        <Button
          type="button"
          variant={confirm ? "destructive" : "outline"}
          className="h-10 self-start rounded-xl"
          disabled={busy !== null}
          onClick={() => (confirm ? void run("close", () => closeFund(code)) : setConfirm(true))}
        >
          {confirm ? "Xác nhận đóng quỹ" : "Đóng quỹ"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
