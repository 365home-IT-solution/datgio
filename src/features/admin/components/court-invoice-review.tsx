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
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"" | "issue" | "reject">("");
  const [error, setError] = useState("");

  const run = async (kind: "issue" | "reject") => {
    if (kind === "issue" && !number.trim()) return setError("Nhập số hoá đơn.");
    if (kind === "reject" && !reason.trim()) return setError("Nhập lý do từ chối.");
    setPending(kind);
    setError("");
    const result = await (
      kind === "issue"
        ? issueCourtInvoice(request.id, { number: number.trim(), fileUrl: fileUrl.trim() || null })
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
              <TextField label="Số hoá đơn" value={number} onChange={setNumber} maxLength={50} />
              <TextField
                label="Đường dẫn tệp hoá đơn (không bắt buộc)"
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
                ? `Đã xuất hoá đơn số ${request.invoiceNumber ?? ""}.`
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
