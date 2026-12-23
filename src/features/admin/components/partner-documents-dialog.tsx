"use client";

import { FileText, LoaderCircle, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";
import {
  addPartnerDocument,
  listPartnerDocuments,
  removePartnerDocument,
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
import type { PartnerDocument, PartnerProfile } from "@/types/admin";
import { formatDateTime } from "../format";

const MAX_BYTES = 10 * 1024 * 1024;
const GROUPS: { kind: PartnerDocument["kind"]; title: string; hint: string }[] = [
  {
    kind: "bank_card",
    title: "Ảnh thẻ ngân hàng",
    hint: "Mặt thẻ hoặc giấy xác nhận tài khoản nhận tiền.",
  },
  {
    kind: "verification",
    title: "Tài liệu xác minh doanh nghiệp",
    hint: "Giấy phép kinh doanh, giấy chứng nhận đăng ký, giấy uỷ quyền…",
  },
  {
    kind: "contract",
    title: "Hợp đồng đã ký",
    hint: "Bản scan hoặc PDF hợp đồng hợp tác đã ký hai bên.",
  },
];

/**
 * Tài liệu của đối tác (như các tab Tài chính, Tài liệu và xác minh, Hợp đồng của 365sport): tải PDF hoặc ảnh
 * (tối đa 10 MB), lưu riêng tư ở backend và chỉ admin xem lại được.
 */
export function PartnerDocumentsDialog({ partner }: { partner: PartnerProfile }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PartnerDocument[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const inputId = useId();

  const load = async () => {
    setItems(null);
    setError("");
    const result = await listPartnerDocuments(partner.id).catch(() => null);
    if (result?.ok) setItems(result.data);
    else setError(result && !result.ok ? result.message : "Không tải được danh sách tài liệu.");
  };

  const upload = async (kind: PartnerDocument["kind"], file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) return setError("Tệp quá lớn, tối đa 10 MB.");
    setError("");
    setBusy(kind);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/admin/invoice", { method: "POST", body });
      const saved = (await response.json().catch(() => null)) as {
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !saved?.path) {
        return setError(saved?.message ?? "Không tải được tệp. Vui lòng thử lại.");
      }
      const result = await addPartnerDocument(partner.id, {
        kind,
        name: file.name.slice(0, 255),
        path: saved.path,
      }).catch(() => null);
      if (!result) return setError("Không lưu được tài liệu. Vui lòng thử lại.");
      if (!result.ok) return setError(result.message);
      await load();
    } catch {
      setError("Không tải được tệp. Vui lòng thử lại.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (item: PartnerDocument) => {
    if (!window.confirm(`Gỡ tài liệu "${item.name}" khỏi hồ sơ?`)) return;
    setBusy(`del-${item.id}`);
    setError("");
    const result = await removePartnerDocument(partner.id, item.id).catch(() => null);
    setBusy(null);
    if (!result) return setError("Không gỡ được tài liệu. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    await load();
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-9 rounded-full px-3 text-sm"
        aria-label={`Tài liệu của ${partner.name}`}
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        <FileText aria-hidden />
        Tài liệu
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}
        >
          <DialogHeader>
            <DialogTitle>Tài liệu của đối tác</DialogTitle>
            <DialogDescription>
              {partner.name} · tệp riêng tư, chỉ quản trị viên xem được. PDF hoặc ảnh JPG, PNG,
              WebP, tối đa 10 MB.
            </DialogDescription>
          </DialogHeader>
          {!items && !error && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              Đang tải…
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {items &&
            GROUPS.map((group) => {
              const rows = items.filter((item) => item.kind === group.kind);
              const id = `${inputId}-${group.kind}`;
              return (
                <section
                  key={group.kind}
                  aria-labelledby={id}
                  className="flex flex-col gap-2 rounded-xl border p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 id={id} className="text-sm font-semibold">
                        {group.title}
                      </h3>
                      <p className="text-xs text-muted-foreground">{group.hint}</p>
                    </div>
                    <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-medium hover:bg-muted">
                      {busy === group.kind ? (
                        <LoaderCircle aria-hidden className="size-4 animate-spin" />
                      ) : (
                        <Upload aria-hidden className="size-4" />
                      )}
                      Tải lên
                      <input
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        className="sr-only"
                        aria-label={`Tải lên ${group.title}`}
                        disabled={busy !== null}
                        onChange={(event) => {
                          void upload(group.kind, event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {rows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Chưa có tệp nào.</p>
                  ) : (
                    <ul className="flex flex-col divide-y text-sm">
                      {rows.map((item) => (
                        <li key={item.id} className="flex items-center gap-3 py-2">
                          <a
                            href={`/api/admin/cccd?path=${encodeURIComponent(item.path)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 truncate font-medium underline"
                          >
                            {item.name}
                          </a>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatDateTime(item.createdAt)}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 shrink-0 rounded-full"
                            aria-label={`Gỡ ${item.name}`}
                            disabled={busy !== null}
                            onClick={() => void remove(item)}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="h-11 rounded-full">
                Đóng
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
