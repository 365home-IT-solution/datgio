"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import {
  changePassword,
  deactivateAccount,
  deleteAccount,
  updateProfile,
} from "@/features/account/profile-actions";
import { signOutAccount } from "@/features/auth/use-account";
import type { MyProfile } from "@/services/backend/account";

const INPUT = "h-10 w-full rounded-xl border bg-background px-3 text-sm";

/** dd/mm/yyyy từ YYYY-MM-DD */
const toDisplay = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

/** dd/mm/yyyy → YYYY-MM-DD, `null` nếu không phải ngày có thật */
function toIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCDate() !== Number(day) || date.getUTCMonth() !== Number(month) - 1) return null;
  return `${year}-${month}-${day}`;
}

type Notice = { ok: boolean; text: string } | null;

function NoticeText({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      role={notice.ok ? "status" : "alert"}
      className={notice.ok ? "mt-2 text-sm text-muted-foreground" : "mt-2 text-sm text-destructive"}
    >
      {notice.text}
    </p>
  );
}

/**
 * Quản lý tài khoản khách (như `ZaloOtpController` của 365sport): sửa tên và ngày sinh, đổi hoặc đặt mật khẩu, tự vô hiệu
 * hoá hoặc xoá tài khoản. Hai việc cuối đăng xuất ngay sau khi thành công.
 */
export function AccountSettings({ profile }: { profile: MyProfile }) {
  const [name, setName] = useState(profile.fullName ?? "");
  const [birth, setBirth] = useState(toDisplay(profile.dateOfBirth));
  const [profileNotice, setProfileNotice] = useState<Notice>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordNotice, setPasswordNotice] = useState<Notice>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [dangerNotice, setDangerNotice] = useState<Notice>(null);
  const [dangerBusy, setDangerBusy] = useState(false);

  const saveProfile = async () => {
    const iso = toIso(birth);
    if (!iso)
      return setProfileNotice({ ok: false, text: "Ngày sinh chưa đúng. Ví dụ: 25/08/1995" });
    setSavingProfile(true);
    setProfileNotice(null);
    const result = await updateProfile({ fullName: name, dateOfBirth: iso }).catch(() => null);
    setSavingProfile(false);
    if (!result) return setProfileNotice({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    setProfileNotice(
      result.ok ? { ok: true, text: "Đã lưu thông tin." } : { ok: false, text: result.message },
    );
  };

  const savePassword = async () => {
    if (next !== confirm) {
      return setPasswordNotice({ ok: false, text: "Mật khẩu nhập lại chưa khớp." });
    }
    setSavingPassword(true);
    setPasswordNotice(null);
    const result = await changePassword({
      currentPassword: profile.hasPassword ? current : undefined,
      newPassword: next,
    }).catch(() => null);
    setSavingPassword(false);
    if (!result) return setPasswordNotice({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    if (!result.ok) return setPasswordNotice({ ok: false, text: result.message });
    setCurrent("");
    setNext("");
    setConfirm("");
    setPasswordNotice({ ok: true, text: "Đã lưu mật khẩu." });
  };

  const danger = async (kind: "deactivate" | "delete") => {
    const question =
      kind === "deactivate"
        ? "Vô hiệu hoá tài khoản? Bạn sẽ không đăng nhập được cho đến khi datgio.vn mở lại."
        : "Xoá tài khoản? Thông tin và điểm thưởng sẽ không khôi phục được.";
    if (!window.confirm(question)) return;
    setDangerBusy(true);
    setDangerNotice(null);
    const result = await (kind === "deactivate" ? deactivateAccount() : deleteAccount()).catch(
      () => null,
    );
    if (!result) {
      setDangerBusy(false);
      return setDangerNotice({ ok: false, text: "Không thực hiện được. Vui lòng thử lại." });
    }
    if (!result.ok) {
      setDangerBusy(false);
      return setDangerNotice({ ok: false, text: result.message });
    }
    await signOutAccount(routes.home);
  };

  return (
    <div className="mt-5 space-y-5 border-t pt-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void saveProfile();
        }}
      >
        <h3 className="font-semibold">Chỉnh sửa thông tin</h3>
        <div className="mt-2 space-y-2">
          <input
            aria-label="Họ và tên"
            autoComplete="name"
            maxLength={255}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={INPUT}
          />
          <input
            aria-label="Ngày sinh (ngày/tháng/năm)"
            placeholder="dd/mm/yyyy"
            inputMode="numeric"
            autoComplete="bday"
            value={birth}
            onChange={(event) => setBirth(event.target.value)}
            className={INPUT}
          />
        </div>
        <Button type="submit" disabled={savingProfile} className="mt-3 h-10 rounded-xl">
          {savingProfile && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu thông tin
        </Button>
        <NoticeText notice={profileNotice} />
      </form>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void savePassword();
        }}
      >
        <h3 className="font-semibold">{profile.hasPassword ? "Đổi mật khẩu" : "Đặt mật khẩu"}</h3>
        <div className="mt-2 space-y-2">
          {profile.hasPassword && (
            <input
              type="password"
              aria-label="Mật khẩu hiện tại"
              autoComplete="current-password"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              className={INPUT}
            />
          )}
          <input
            type="password"
            aria-label="Mật khẩu mới (ít nhất 8 ký tự)"
            placeholder="Mật khẩu mới (ít nhất 8 ký tự)"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            className={INPUT}
          />
          <input
            type="password"
            aria-label="Nhập lại mật khẩu mới"
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className={INPUT}
          />
        </div>
        <Button
          type="submit"
          disabled={savingPassword || next.length < 8}
          className="mt-3 h-10 rounded-xl"
        >
          {savingPassword && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu mật khẩu
        </Button>
        <NoticeText notice={passwordNotice} />
      </form>

      <div>
        <h3 className="font-semibold">Vô hiệu hoá hoặc xoá tài khoản</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={dangerBusy}
            className="h-10 rounded-xl"
            onClick={() => void danger("deactivate")}
          >
            Vô hiệu hoá
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={dangerBusy}
            className="h-10 rounded-xl text-destructive"
            onClick={() => void danger("delete")}
          >
            Xoá tài khoản
          </Button>
        </div>
        <NoticeText notice={dangerNotice} />
      </div>
    </div>
  );
}
