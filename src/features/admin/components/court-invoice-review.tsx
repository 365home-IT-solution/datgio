"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { issueCourtInvoice, rejectCourtInvoice } from "@/app/admin/actions";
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
import type { CourtInvoiceRequest } from "@/types/admin";
import { TextField } from "./form-fields";

/**
 * Duyệt một yêu cầu hoá đơn VAT: bấm "Duyệt" mở hộp xem đủ thông tin công ty, nhập số hoá đơn rồi xuất, hoặc nhập lý do để từ
 * chối. Khách được báo ở cả hai trường hợp.
 */
export function CourtInvoiceReview({ request }: { request: CourtInvoiceRequest }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"" | "issue" | "reject">("");
  const [error, setError] = useState("");

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return setError("Tệp quá lớn, tối đa 10 MB.");
    setUploading(true);
    setError("");
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await fetch("/api/admin/invoice", { method: "POST", body });
      const data = (await response.json().catch(() => null)) as {
        path?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.path) {
        setError(data?.message ?? "Không tải được tệp. Vui lòng thử lại.");
      } else {
        setFilePath(data.path);
        setFileName(file.name);
      }
    } catch {
      setError("Không tải được tệp. Vui lòng thử lại.");
    } finally {
      setUploading(false);
    }
  };

  const run = async (kind: "issue" | "reject") => {
    if (kind === "issue" && !number.trim()) return setError("Nhập số hoá đơn.");
    if (kind === "reject" && !reason.trim()) return setError("Nhập lý do từ chối.");
    setPending(kind);
    setError("");
    const result = await (
      kind === "issue"
        ? issueCourtInvoice(request.id, {
            number: number.trim(),
            fileUrl: filePath ? null : fileUrl.trim() || null,
            filePath,
          })
        : rejectCourtInvoice(request.id, reason.trim())
    ).catch(() => null);
    setPending("");
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const rows: [string, string][] = [
    ["Công ty", request.companyName],
    ["Mã số thuế", request.taxCode],
    ["Địa chỉ", request.address],
    ["Email nhận hoá đơn", request.email],
    ...(request.note ? ([["Ghi chú", request.note]] as [string, string][]) : []),
  ];

  return (
    <>
      <Button
        type="button"
        size="sm"
        className="rounded-full"
        variant={request.status === "pending" ? "default" : "outline"}
        onClick={() => setOpen(true)}
      >
        {request.status === "pending" ? "Duyệt" : "Xem"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} rounded-3xl`}>
          <DialogHeader>
            <DialogTitle>Hoá đơn VAT đơn {request.bookingCode}</DialogTitle>
            <DialogDescription>
              Khách {request.buyer}. Kiểm tra thông tin công ty rồi xuất hoặc từ chối; khách được
              báo ngay.
            </DialogDescription>
          </DialogHeader>
          <dl className="space-y-2 rounded-2xl bg-muted p-4 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {request.status === "pending" ? (
            <div className="flex flex-col gap-3">
              <TextField
                label="Số hoá đơn"
                value={number}
                onChange={(value) => {
                  setNumber(value);
                  setError("");
                }}
                maxLength={50}
              />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Tệp hoá đơn (không bắt buộc)</span>
                <input
                  type="file"
                  accept=".pdf,.xml,application/pdf,text/xml,application/xml,image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(event) => void upload(event.target.files?.[0])}
                  className="text-sm file:mr-3 file:rounded-full file:border file:bg-background file:px-4 file:py-2 file:text-sm"
                />
                <span className="text-xs text-muted-foreground">
                  {uploading
                    ? "Đang tải lên..."
                    : filePath
                      ? `Đã tải: ${fileName}`
                      : "PDF, XML hoặc ảnh, tối đa 10 MB. Khách tải được ở trang đơn của mình."}
                </span>
              </div>
              <TextField
                label="Hoặc đường dẫn tệp hoá đơn (không bắt buộc)"
                value={fileUrl}
                onChange={setFileUrl}
                placeholder="https://..."
              />
              <TextField
                label="Lý do từ chối"
                value={reason}
                onChange={setReason}
                maxLength={500}
              />
            </div>
          ) : (
            <p className="text-sm">
              {request.status === "issued"
                ? `Đã xuất hoá đơn số ${request.invoiceNumber ?? ""}.${request.invoiceFile?.startsWith("invoice/") ? " Có tệp đính kèm." : ""}`
                : `Đã từ chối: ${request.rejectReason ?? ""}`}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Đóng
              </Button>
            </DialogClose>
            {request.status === "pending" && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full text-destructive"
                  disabled={pending !== ""}
                  onClick={() => run("reject")}
                >
                  {pending === "reject" && <LoaderCircle aria-hidden className="animate-spin" />}
                  Từ chối
                </Button>
                <Button
                  type="button"
                  className="rounded-full"
                  disabled={pending !== ""}
                  onClick={() => run("issue")}
                >
                  {pending === "issue" && <LoaderCircle aria-hidden className="animate-spin" />}
                  Xuất hoá đơn
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
