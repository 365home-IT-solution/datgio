"use client";

import { FileSignature, LoaderCircle, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  getPartnerContract,
  revokeContractShare,
  runContractAction,
  savePartnerContractTerms,
} from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import { formatDateTime } from "@/features/admin/format";
import type { PartnerContract, PartnerProfile } from "@/types/admin";
import { SelectField, TextAreaField, TextField } from "./form-fields";

const STATUS = [
  { value: "draft", label: "Nháp" },
  { value: "active", label: "Đang hiệu lực" },
  { value: "expired", label: "Hết hạn" },
  { value: "terminated", label: "Đã chấm dứt" },
];
const CYCLE = [
  { value: "weekly", label: "Hàng tuần" },
  { value: "biweekly", label: "Hai tuần một lần" },
  { value: "monthly", label: "Hàng tháng" },
];
const KIND = [
  { value: "contract", label: "Hợp đồng" },
  { value: "appendix", label: "Phụ lục" },
];
const KIND_LABEL: Record<string, string> = {
  contract: "Hợp đồng",
  appendix: "Phụ lục",
  renewal: "Gia hạn",
  termination: "Chấm dứt",
};

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);

/** Hợp đồng của đối tác: điều khoản, phiên bản có mã băm, ký, gia hạn, chấm dứt, đường dẫn chia sẻ */
export function PartnerContractDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PartnerContract | null>(null);
  const [terms, setTerms] = useState<PartnerContract["terms"] | null>(null);
  const [version, setVersion] = useState({
    versionLabel: "",
    kind: "contract",
    changeNote: "",
    content: "",
  });
  const [renew, setRenew] = useState({ months: "12", note: "" });
  const [reason, setReason] = useState("");
  const [share, setShare] = useState({ versionId: "", days: "30", password: "", max: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await getPartnerContract(partner.id).catch(() => null);
    if (result?.ok) {
      setData(result.data);
      setTerms(result.data.terms);
    } else setError(result && !result.ok ? result.message : "Không tải được hợp đồng.");
  };

  const act = async <T,>(call: () => Promise<Result<T>>, done?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    const result = await call().catch(() => null);
    setBusy(false);
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return null;
    }
    if (!result.ok) {
      setError(result.message);
      return null;
    }
    if (done) setNotice(done);
    await load();
    return result.data;
  };

  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setNotice("Đã sao chép đường dẫn."),
      () => setNotice(text),
    );
  };

  const set = <K extends keyof PartnerContract["terms"]>(key: K, value: string) =>
    setTerms((t) => (t ? { ...t, [key]: value } : t));

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Hợp đồng của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          setError("");
          setNotice("");
          void load();
        }}
      >
        <FileSignature aria-hidden />
        Hợp đồng
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>Hợp đồng đối tác</DialogTitle>
            <DialogDescription>
              {partner.name} · mỗi phiên bản có mã băm nội dung để chống sửa sau khi ký.
            </DialogDescription>
          </DialogHeader>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && <p className="text-sm break-all text-muted-foreground">{notice}</p>}

          {terms && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void act(() => savePartnerContractTerms(partner.id, terms), "Đã lưu điều khoản.");
              }}
            >
              <h3 className="text-sm font-semibold">Điều khoản</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  label="Số hợp đồng"
                  value={terms.contractCode ?? ""}
                  onChange={(v) => set("contractCode", v)}
                />
                <SelectField
                  label="Trạng thái"
                  value={terms.contractStatus}
                  options={STATUS}
                  onChange={(v) => set("contractStatus", v)}
                />
                <TextField
                  label="Ngày ký (YYYY-MM-DD)"
                  value={terms.signedAt ?? ""}
                  onChange={(v) => set("signedAt", v)}
                />
                <TextField
                  label="Ngày hết hạn (YYYY-MM-DD)"
                  value={terms.expiresAt ?? ""}
                  onChange={(v) => set("expiresAt", v)}
                />
                <TextField
                  label="Hoa hồng"
                  value={terms.commissionRate ?? ""}
                  onChange={(v) => set("commissionRate", v)}
                />
                <SelectField
                  label="Chu kỳ thanh toán"
                  value={terms.paymentCycle}
                  options={CYCLE}
                  onChange={(v) => set("paymentCycle", v)}
                />
              </div>
              <TextAreaField
                label="Chính sách huỷ"
                value={terms.cancellationPolicy ?? ""}
                onChange={(v) => set("cancellationPolicy", v)}
              />
              <Button
                type="submit"
                disabled={busy}
                className="h-10 self-end rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu điều khoản
              </Button>
            </form>
          )}

          <h3 className="text-sm font-semibold">Các phiên bản</h3>
          <ul className="flex flex-col divide-y rounded-xl border">
            {data?.versions.map((v) => (
              <li key={v.id} className="flex flex-col gap-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {v.versionLabel} · {KIND_LABEL[v.kind] ?? v.kind}
                  </span>
                  <span className="text-xs text-muted-foreground">{v.status}</span>
                </div>
                {v.changeNote && <p className="text-xs text-muted-foreground">{v.changeNote}</p>}
                <p className="font-mono text-xs break-all text-muted-foreground">
                  sha256 {v.contentHash}
                  {!v.integrityOk && (
                    <span className="ml-2 inline-flex items-center gap-1 text-destructive">
                      <ShieldAlert aria-hidden className="size-3.5" />
                      Nội dung không khớp mã băm
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  Đối tác:{" "}
                  {v.partnerSignedAt
                    ? `${v.partnerSignedByName} ký ${formatDateTime(v.partnerSignedAt)} (IP ${v.partnerSignedIp ?? "?"})`
                    : "chưa ký"}
                  {" · "}Nền tảng:{" "}
                  {v.platformSignedAt ? formatDateTime(v.platformSignedAt) : "chưa ký"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {!v.partnerSignedAt && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => copy(`${origin()}/contracts/sign/${v.signingToken}`)}
                    >
                      Sao chép đường dẫn ký
                    </Button>
                  )}
                  {v.partnerSignedAt && !v.platformSignedAt && (
                    <Button
                      type="button"
                      disabled={busy}
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() =>
                        void act(
                          () =>
                            runContractAction(partner.id, {
                              type: "platformSign",
                              versionId: v.id,
                            }),
                          "Nền tảng đã ký.",
                        )
                      }
                    >
                      Nền tảng ký
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {data?.versions.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">Chưa có phiên bản nào.</li>
            )}
          </ul>

          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void act(
                () => runContractAction(partner.id, { type: "version", input: version }),
                "Đã tạo phiên bản. Gửi đường dẫn ký cho đối tác.",
              ).then((ok) => {
                if (ok)
                  setVersion({ versionLabel: "", kind: "contract", changeNote: "", content: "" });
              });
            }}
          >
            <h3 className="text-sm font-semibold">Tạo phiên bản mới</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Tên phiên bản (vd v1.0)"
                value={version.versionLabel}
                onChange={(versionLabel) => setVersion((f) => ({ ...f, versionLabel }))}
              />
              <SelectField
                label="Loại"
                value={version.kind}
                options={KIND}
                onChange={(kind) => setVersion((f) => ({ ...f, kind }))}
              />
            </div>
            <TextField
              label="Ghi chú thay đổi"
              value={version.changeNote}
              onChange={(changeNote) => setVersion((f) => ({ ...f, changeNote }))}
            />
            <TextAreaField
              label="Nội dung hợp đồng"
              rows={8}
              value={version.content}
              onChange={(content) => setVersion((f) => ({ ...f, content }))}
            />
            <Button
              type="submit"
              disabled={busy}
              className="h-10 self-end rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              Tạo phiên bản
            </Button>
          </form>

          <h3 className="text-sm font-semibold">Gia hạn và chấm dứt</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <form
              className="flex flex-col gap-3 rounded-xl border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void act(
                  () =>
                    runContractAction(partner.id, {
                      type: "renew",
                      input: { months: Number(renew.months), note: renew.note },
                    }),
                  "Đã gia hạn.",
                );
              }}
            >
              <TextField
                label="Số tháng gia hạn"
                inputMode="numeric"
                value={renew.months}
                onChange={(months) => setRenew((f) => ({ ...f, months }))}
              />
              <TextField
                label="Ghi chú"
                value={renew.note}
                onChange={(note) => setRenew((f) => ({ ...f, note }))}
              />
              <Button type="submit" disabled={busy} variant="outline" className="h-9 rounded-full">
                Gia hạn
              </Button>
            </form>
            <form
              className="flex flex-col gap-3 rounded-xl border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!window.confirm("Chấm dứt hợp đồng với đối tác này?")) return;
                void act(
                  () => runContractAction(partner.id, { type: "terminate", input: { reason } }),
                  "Đã chấm dứt hợp đồng.",
                );
              }}
            >
              <TextField label="Lý do chấm dứt" value={reason} onChange={setReason} />
              <Button type="submit" disabled={busy} variant="outline" className="h-9 rounded-full">
                Chấm dứt hợp đồng
              </Button>
            </form>
          </div>

          <h3 className="text-sm font-semibold">Đường dẫn chia sẻ</h3>
          <ul className="flex flex-col divide-y rounded-xl border">
            {data?.links.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {l.versionLabel}
                    {l.hasPassword ? " · có mật khẩu" : ""}
                    {l.revokedAt ? " · đã thu hồi" : ""}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {l.viewCount}
                    {l.maxDownloads !== null ? `/${l.maxDownloads}` : ""} lượt xem
                    {l.expiresAt ? ` · hết hạn ${formatDateTime(l.expiresAt)}` : ""}
                  </span>
                </span>
                {!l.revokedAt && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => copy(`${origin()}/contracts/share/${l.token}`)}
                    >
                      Sao chép
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      aria-label="Thu hồi đường dẫn"
                      className="h-8 rounded-full px-3"
                      onClick={() => void act(() => revokeContractShare(partner.id, l.id))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </>
                )}
              </li>
            ))}
            {data?.links.length === 0 && (
              <li className="px-4 py-3 text-sm text-muted-foreground">Chưa có đường dẫn nào.</li>
            )}
          </ul>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const versionId = Number(share.versionId || data?.versions[0]?.id);
              if (!versionId) return setError("Chọn phiên bản để chia sẻ.");
              void act(
                () =>
                  runContractAction(partner.id, {
                    type: "share",
                    versionId,
                    input: {
                      expiresInDays: share.days ? Number(share.days) : null,
                      password: share.password,
                      maxDownloads: share.max ? Number(share.max) : null,
                    },
                  }),
                "Đã tạo đường dẫn chia sẻ.",
              );
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Phiên bản"
                value={share.versionId || String(data?.versions[0]?.id ?? "")}
                options={(data?.versions ?? []).map((v) => ({
                  value: String(v.id),
                  label: v.versionLabel,
                }))}
                onChange={(versionId) => setShare((f) => ({ ...f, versionId }))}
              />
              <TextField
                label="Hết hạn sau (ngày)"
                inputMode="numeric"
                value={share.days}
                onChange={(days) => setShare((f) => ({ ...f, days }))}
              />
              <TextField
                label="Mật khẩu (không bắt buộc)"
                value={share.password}
                onChange={(password) => setShare((f) => ({ ...f, password }))}
              />
              <TextField
                label="Giới hạn lượt xem"
                inputMode="numeric"
                value={share.max}
                onChange={(max) => setShare((f) => ({ ...f, max }))}
              />
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={busy}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                Tạo đường dẫn chia sẻ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
