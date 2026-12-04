"use client";

import { LoaderCircle, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceField, TextAreaField, TextField } from "@/features/admin/components/form-fields";
import { sendBroadcast } from "@/features/broadcast/actions";

/** Soạn thông báo gửi hàng loạt: tất cả khách hoặc theo số điện thoại, gửi ngay hoặc hẹn giờ */
export function BroadcastForm() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"all" | "phones">("all");
  const [phones, setPhones] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async () => {
    const list = phones
      .split(/[\s,;]+/)
      .map((phone) => phone.trim())
      .filter(Boolean);
    if (!title.trim()) return setMessage({ ok: false, text: "Nhập tiêu đề." });
    if (!body.trim()) return setMessage({ ok: false, text: "Nhập nội dung." });
    if (audience === "phones" && list.length === 0) {
      return setMessage({ ok: false, text: "Nhập ít nhất một số điện thoại người nhận." });
    }
    setPending(true);
    setMessage(null);
    const result = await sendBroadcast({
      title: title.trim(),
      body: body.trim(),
      audience,
      phones: audience === "phones" ? list : null,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    }).catch(() => null);
    setPending(false);
    if (!result) return setMessage({ ok: false, text: "Không gửi được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setTitle("");
    setBody("");
    setPhones("");
    setScheduledAt("");
    setMessage({
      ok: true,
      text:
        result.data.status === "scheduled"
          ? "Đã hẹn giờ gửi thông báo."
          : `Đã gửi đến ${result.data.sentCount} khách.`,
    });
  };

  return (
    <section
      aria-label="Soạn thông báo"
      className="flex flex-col gap-4 rounded-3xl bg-background p-5 md:p-8"
    >
      <h2 className="text-lg font-semibold">Soạn thông báo</h2>
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          className="md:col-span-2"
          label="Tiêu đề"
          value={title}
          onChange={setTitle}
          maxLength={255}
        />
        <TextAreaField
          className="md:col-span-2"
          label="Nội dung"
          value={body}
          onChange={setBody}
          rows={4}
          maxLength={1000}
        />
        <ChoiceField
          label="Gửi đến"
          value={audience}
          onChange={(value) => setAudience(value === "phones" ? "phones" : "all")}
          options={[
            { value: "all", label: "Tất cả khách" },
            { value: "phones", label: "Theo số điện thoại" },
          ]}
        />
        <TextField
          label="Hẹn giờ gửi"
          type="datetime-local"
          value={scheduledAt}
          onChange={setScheduledAt}
          hint="Để trống để gửi ngay."
        />
        {audience === "phones" && (
          <TextAreaField
            className="md:col-span-2"
            label="Số điện thoại người nhận"
            value={phones}
            onChange={setPhones}
            rows={3}
            hint="Cách nhau bằng dấu phẩy, khoảng trắng hoặc xuống dòng (tối đa 500 số)."
          />
        )}
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <Button
            type="submit"
            disabled={pending}
            className="h-11 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
          >
            {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Send aria-hidden />}
            {scheduledAt ? "Hẹn giờ gửi" : "Gửi ngay"}
          </Button>
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={message.ok ? "text-sm text-primary" : "text-sm text-destructive"}
            >
              {message.text}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
