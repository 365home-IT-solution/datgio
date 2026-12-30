"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  decideTeamMember,
  disbandTeam,
  inviteTeamMember,
  leaveTeam,
  removeTeamMember,
  updateTeam,
} from "@/features/team/actions";
import type { TeamDetail } from "@/types/team";

const INPUT = "h-10 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm";

type Outcome = { ok: boolean; message?: string };

/**
 * Thành viên và quản lý nhóm: trưởng nhóm đổi tên, mời theo số điện thoại, duyệt hoặc từ chối yêu cầu, xoá thành viên,
 * giải tán; thành viên rời nhóm. Các thao tác huỷ cần bấm xác nhận lần hai.
 */
export function TeamPeople({ team }: { team: TeamDetail }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState(team.name);
  const [description, setDescription] = useState(team.description ?? "");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = async (work: () => Promise<Outcome>, done?: () => void, message?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await work().catch(() => null);
    setBusy(false);
    setConfirm(null);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message ?? "Không thực hiện được.");
    if (message) setNotice(message);
    done?.();
  };

  const confirmable = (
    key: string,
    label: string,
    work: () => Promise<Outcome>,
    done?: () => void,
  ) => (
    <Button
      type="button"
      size="sm"
      variant={confirm === key ? "destructive" : "outline"}
      className="rounded-xl"
      disabled={busy}
      onClick={() => (confirm === key ? void run(work, done) : setConfirm(key))}
    >
      {confirm === key ? "Xác nhận" : label}
    </Button>
  );

  const backToList = () => router.replace(routes.teams);

  return (
    <div className="flex flex-col gap-6">
      {team.isLeader && (
        <form
          className="flex flex-col gap-3 rounded-2xl border p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                updateTeam(team.code, {
                  name: name.trim(),
                  description: description.trim() || null,
                }),
              undefined,
              "Đã lưu thông tin nhóm.",
            );
          }}
        >
          <h2 className="font-semibold">Thông tin nhóm</h2>
          <input
            className={`${INPUT} flex-none`}
            aria-label="Tên nhóm"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className={`${INPUT} flex-none`}
            aria-label="Mô tả nhóm"
            placeholder="Mô tả (không bắt buộc)"
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <Button type="submit" variant="outline" className="h-10 w-fit rounded-xl" disabled={busy}>
            Lưu
          </Button>
        </form>
      )}

      <section aria-labelledby="members">
        <h2 id="members" className="font-semibold">
          Thành viên ({team.memberCount})
        </h2>
        <ul className="mt-3 divide-y rounded-2xl border">
          {(team.members ?? []).map((member) => (
            <li
              key={member.customerId}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">{member.name}</span>
                {member.isLeader && (
                  <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                    Trưởng nhóm
                  </span>
                )}
                {member.phone && (
                  <span className="block text-xs text-muted-foreground">{member.phone}</span>
                )}
              </span>
              {team.isLeader &&
                !member.isLeader &&
                member.memberId !== null &&
                confirmable(`remove-${member.memberId}`, "Xoá khỏi nhóm", () =>
                  removeTeamMember(team.code, member.memberId as number),
                )}
            </li>
          ))}
        </ul>
      </section>

      {team.isLeader && (
        <>
          <section aria-labelledby="requests">
            <h2 id="requests" className="font-semibold">
              Yêu cầu xin vào nhóm ({team.pendingRequests?.length ?? 0})
            </h2>
            {(team.pendingRequests ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Chưa có yêu cầu nào.</p>
            ) : (
              <ul className="mt-3 divide-y rounded-2xl border">
                {team.pendingRequests?.map((item) => (
                  <li
                    key={item.memberId}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <span>
                      <span className="font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">{item.phone}</span>
                    </span>
                    <span className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="rounded-xl"
                        disabled={busy}
                        onClick={() =>
                          void run(() => decideTeamMember(team.code, item.memberId, "approved"))
                        }
                      >
                        Duyệt
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-xl"
                        disabled={busy}
                        onClick={() =>
                          void run(() => decideTeamMember(team.code, item.memberId, "rejected"))
                        }
                      >
                        Từ chối
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="invite">
            <h2 id="invite" className="font-semibold">
              Mời thành viên
            </h2>
            <form
              className="mt-3 flex flex-wrap gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void run(
                  () => inviteTeamMember(team.code, phone.trim()),
                  () => setPhone(""),
                  "Đã gửi lời mời.",
                );
              }}
            >
              <input
                className={INPUT}
                type="tel"
                inputMode="tel"
                aria-label="Số điện thoại người được mời"
                placeholder="Số điện thoại của khách đã có tài khoản"
                maxLength={20}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
              <Button
                type="submit"
                className="h-10 rounded-xl"
                disabled={busy || phone.trim().length < 9}
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Mời
              </Button>
            </form>
            {(team.invited ?? []).length > 0 && (
              <ul className="mt-3 divide-y rounded-2xl border">
                {team.invited?.map((item) => (
                  <li
                    key={item.memberId}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <span>
                      <span className="font-medium">{item.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {item.phone} · chờ đồng ý
                      </span>
                    </span>
                    {confirmable(`revoke-${item.memberId}`, "Thu hồi lời mời", () =>
                      removeTeamMember(team.code, item.memberId),
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && <p className="text-sm text-primary">{notice}</p>}

      <div className="flex flex-wrap gap-2">
        {team.isLeader
          ? confirmable("disband", "Giải tán nhóm", () => disbandTeam(team.code), backToList)
          : confirmable("leave", "Rời nhóm", () => leaveTeam(team.code), backToList)}
      </div>
    </div>
  );
}
