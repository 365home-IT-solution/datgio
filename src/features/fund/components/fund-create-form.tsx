"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { BANKS, OTHER_BANK } from "@/features/admin/banks";
import { createFund, joinFund } from "@/features/fund/actions";
import { parseMoney } from "@/features/warehouse/format";

const INPUT = "h-10 w-full rounded-xl border bg-background px-3 text-sm";
const LABEL = "flex flex-col gap-1 text-sm";

const minuteOf = (text: string) => {
  const [hour, minute] = text.split(":").map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
};

/** Tạo quỹ mới (người tạo là trưởng nhóm, nhận tiền vào tài khoản của mình) và xin vào quỹ bằng mã */
export function FundCreateForm({
  courts,
  teams,
}: {
  courts: { id: number; name: string }[];
  teams: { code: string; name: string }[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [target, setTarget] = useState("");
  const [bank, setBank] = useState<string>(BANKS[0].code);
  const [bin, setBin] = useState<string>(BANKS[0].bin);
  const [account, setAccount] = useState("");
  const [holder, setHolder] = useState("");
  const [courtId, setCourtId] = useState("");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [teamCode, setTeamCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const pickBank = (value: string) => {
    setBank(value);
    const found = BANKS.find((item) => item.code === value);
    if (found) setBin(found.bin);
  };

  const create = async () => {
    const amount = parseMoney(target);
    if (title.trim().length < 3) return setError("Tên quỹ tối thiểu 3 ký tự.");
    if (amount === null || Number.isNaN(amount) || amount < 1000) {
      return setError("Mục tiêu tối thiểu 1.000 đ.");
    }
    if (!/^\d{6}$/.test(bin)) return setError("Mã BIN ngân hàng gồm 6 chữ số.");
    if (!/^[0-9A-Za-z]{4,50}$/.test(account.trim())) return setError("Số tài khoản không hợp lệ.");
    if (holder.trim().length < 2) return setError("Nhập tên chủ tài khoản.");
    const from = start ? minuteOf(start) : null;
    const to = end ? minuteOf(end) : null;
    if ((from === null) !== (to === null)) return setError("Nhập đủ giờ bắt đầu và kết thúc.");
    if (from !== null && to !== null && to <= from)
      return setError("Giờ kết thúc phải sau giờ bắt đầu.");
    setBusy("create");
    setError("");
    setNotice("");
    const result = await createFund({
      title: title.trim(),
      note: note.trim() || null,
      targetAmount: amount,
      bankBin: bin,
      bankAccountNumber: account.trim(),
      bankAccountHolder: holder.trim(),
      courtId: courtId ? Number(courtId) : null,
      slotDate: date || null,
      slotStartMinute: from,
      slotEndMinute: to,
      teamCode: teamCode || null,
    }).catch(() => null);
    setBusy(null);
    if (!result) return setError("Không tạo được quỹ. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    router.push(routes.fund(result.data.code));
  };

  const join = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 8) return setError("Mã quỹ gồm 8 ký tự.");
    setBusy("join");
    setError("");
    setNotice("");
    const result = await joinFund(code).catch(() => null);
    setBusy(null);
    if (!result) return setError("Không gửi được yêu cầu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setJoinCode("");
    if (result.data.status === "approved") return router.push(routes.fund(code));
    setNotice("Đã gửi yêu cầu, chờ trưởng nhóm duyệt. Mở quỹ để theo dõi sau khi được duyệt.");
    router.push(routes.fund(code));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <form
        className="flex flex-col gap-3 rounded-2xl border p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <h2 className="font-semibold">Tạo quỹ góp tiền đặt sân</h2>
        <p className="text-xs text-muted-foreground">
          Tiền chuyển thẳng vào tài khoản của bạn qua mã VietQR, hệ thống chỉ theo dõi ai đã góp bao
          nhiêu. Quỹ không giữ chỗ sân: đủ tiền rồi bạn tự đặt sân bình thường.
        </p>
        <label className={LABEL}>
          Tên quỹ
          <input
            className={INPUT}
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className={LABEL}>
          Mục tiêu (đ)
          <input
            className={INPUT}
            inputMode="numeric"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
        <div className="grid gap-3 md:grid-cols-3">
          <label className={LABEL}>
            Chi nhánh dự định
            <select className={INPUT} value={courtId} onChange={(e) => setCourtId(e.target.value)}>
              <option value="">Chưa chọn</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            Ngày chơi
            <input
              className={INPUT}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className={LABEL}>
              Từ giờ
              <input
                className={INPUT}
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label className={LABEL}>
              Đến giờ
              <input
                className={INPUT}
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
        </div>
        {teams.length > 0 && (
          <label className={LABEL}>
            Tạo cho nhóm (cả nhóm vào quỹ ngay)
            <select
              className={INPUT}
              value={teamCode}
              onChange={(e) => setTeamCode(e.target.value)}
            >
              <option value="">Không gắn nhóm</option>
              {teams.map((team) => (
                <option key={team.code} value={team.code}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          <label className={LABEL}>
            Ngân hàng nhận tiền
            <select className={INPUT} value={bank} onChange={(e) => pickBank(e.target.value)}>
              {BANKS.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
              <option value={OTHER_BANK}>Khác (nhập mã BIN)</option>
            </select>
          </label>
          {bank === OTHER_BANK && (
            <label className={LABEL}>
              Mã BIN (6 số)
              <input
                className={INPUT}
                inputMode="numeric"
                maxLength={6}
                value={bin}
                onChange={(e) => setBin(e.target.value)}
              />
            </label>
          )}
          <label className={LABEL}>
            Số tài khoản
            <input
              className={INPUT}
              maxLength={50}
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
          </label>
          <label className={LABEL}>
            Chủ tài khoản
            <input
              className={INPUT}
              maxLength={150}
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
            />
          </label>
        </div>
        <label className={LABEL}>
          Ghi chú
          <textarea
            className="min-h-20 w-full rounded-xl border bg-background px-3 py-2 text-sm"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button type="submit" className="h-10 self-start rounded-xl" disabled={busy !== null}>
          {busy === "create" && <LoaderCircle aria-hidden className="animate-spin" />}
          Tạo quỹ
        </Button>
      </form>

      <form
        className="flex h-fit flex-col gap-3 rounded-2xl border p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void join();
        }}
      >
        <h2 className="font-semibold">Vào quỹ bằng mã</h2>
        <p className="text-xs text-muted-foreground">
          Nhập mã quỹ trưởng nhóm gửi cho bạn, chờ trưởng nhóm duyệt.
        </p>
        <input
          className={`${INPUT} uppercase`}
          aria-label="Mã quỹ"
          placeholder="Mã 8 ký tự"
          maxLength={8}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value)}
        />
        <Button
          type="submit"
          variant="outline"
          className="h-10 self-start rounded-xl"
          disabled={busy !== null}
        >
          {busy === "join" && <LoaderCircle aria-hidden className="animate-spin" />}
          Xin vào quỹ
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive lg:col-span-2">
          {error}
        </p>
      )}
      {notice && <p className="text-sm text-muted-foreground lg:col-span-2">{notice}</p>}
    </div>
  );
}
