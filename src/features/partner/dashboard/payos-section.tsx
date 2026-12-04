"use client";

import { CircleCheck, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { Button } from "@/components/ui/button";
import {
  loadPartnerPayos,
  removePartnerPayos,
  savePartnerPayos,
} from "@/features/partner/payment-actions";
import type { PayosSetup } from "@/services/backend/partner-payment";

/**
 * Đối tác nhập khoá PayOS riêng (như trang Thiết lập thanh toán của 365sport): khách thanh toán online của sân thuộc đối tác
 * trả thẳng vào kênh PayOS của đối tác. Chưa nhập thì dùng kênh chung của nền tảng nếu có. Khoá bí mật chỉ gửi lên,
 * không bao giờ hiện lại; để trống một ô khi sửa thì giữ khoá cũ.
 */
export function PayosSection() {
  const [setup, setSetup] = useState<PayosSetup | null>(null);
  const [clientId, setClientId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [checksumKey, setChecksumKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void loadPartnerPayos().then((result) => {
      if (result.ok) setSetup(result.setup);
    });
  }, []);

  const finish = (result: Awaited<ReturnType<typeof savePartnerPayos>> | null, done: string) => {
    setBusy(false);
    if (!result) return setError("Không thực hiện được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSetup(result.setup);
    setClientId("");
    setApiKey("");
    setChecksumKey("");
    setMessage(done);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    finish(
      await savePartnerPayos({
        clientId: clientId || undefined,
        apiKey: apiKey || undefined,
        checksumKey: checksumKey || undefined,
        isActive: true,
      }).catch(() => null),
      "Đã lưu khoá PayOS.",
    );
  };

  const remove = async () => {
    if (!window.confirm("Xoá khoá PayOS riêng của bạn?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    finish(await removePartnerPayos().catch(() => null), "Đã xoá khoá PayOS riêng.");
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold tracking-tight">Thanh toán online PayOS</h2>
        <p className="text-muted-foreground">
          Nhập khoá kênh thanh toán PayOS của bạn (my.payos.vn) để khách trả online thẳng vào kênh
          của bạn. Đặt địa chỉ webhook của kênh là{" "}
          <span className="font-mono">/webhooks/payos</span>. Chưa nhập thì dùng kênh chung của nền
          tảng nếu có.
        </p>
      </div>
      {setup?.configured ? (
        <p className="rounded-2xl bg-muted p-4 text-sm">
          Đang dùng khoá PayOS riêng (Client ID {setup.clientIdHint}). Nhập lại ô nào để đổi khoá
          đó, để trống thì giữ nguyên.
        </p>
      ) : (
        setup && (
          <p className="rounded-2xl bg-muted p-4 text-sm">
            {setup.platformFallback
              ? "Chưa có khoá riêng, đang dùng kênh PayOS chung của nền tảng."
              : "Chưa có khoá PayOS, khách chỉ chuyển khoản VietQR."}
          </p>
        )
      )}
      <FieldGroup>
        <FloatingField
          id="partner-payos-client"
          label="Client ID"
          value={clientId}
          onChange={setClientId}
          autoComplete="off"
        />
        <FloatingField
          id="partner-payos-api"
          label="API Key"
          type="password"
          value={apiKey}
          onChange={setApiKey}
          autoComplete="off"
        />
        <FloatingField
          id="partner-payos-checksum"
          label="Checksum Key"
          type="password"
          value={checksumKey}
          onChange={setChecksumKey}
          autoComplete="off"
        />
      </FieldGroup>
      {error && <FieldErrors errors={[error]} />}
      {message && !error && (
        <p role="status" className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-primary" />
          {message}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          className="h-12 rounded-xl px-6"
          disabled={busy || !(clientId || apiKey || checksumKey)}
          onClick={() => void submit()}
        >
          {busy && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu khoá PayOS
        </Button>
        {setup?.configured && (
          <Button
            type="button"
            variant="outline"
            className="h-12 rounded-xl px-6"
            disabled={busy}
            onClick={() => void remove()}
          >
            Xoá khoá riêng
          </Button>
        )}
      </div>
    </section>
  );
}
