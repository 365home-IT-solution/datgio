"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { saveIntegrationSettings } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import type { IntegrationGroup } from "@/types/admin";
import { SelectField, TextAreaField, TextField } from "./form-fields";

const SOURCE = { admin: "Đã nhập ở đây", env: "Đang dùng biến môi trường", null: "Chưa cấu hình" };

/**
 * Một nhóm cấu hình dịch vụ ngoài. Ô khoá bí mật luôn trống (không hiện lại giá trị đã lưu): bỏ trống thì giữ nguyên,
 * nhập mới thì thay. Nút "Xoá" của từng khoá đưa khoá về biến môi trường.
 */
export function IntegrationForm({ group }: { group: IntegrationGroup }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      group.fields.map((f) => [f.key, f.kind === "secret" ? "" : (f.value ?? "")]),
    ),
  );
  const [clear, setClear] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setMessage(null);
    const body: Record<string, string> = {};
    for (const field of group.fields) {
      if (clear.has(field.key)) body[field.key] = "";
      else if (field.kind === "secret") {
        if (values[field.key]) body[field.key] = values[field.key];
      } else if ((field.value ?? "") !== values[field.key]) body[field.key] = values[field.key];
    }
    if (Object.keys(body).length === 0) {
      setSaving(false);
      return setMessage({ ok: true, text: "Chưa có thay đổi nào." });
    }
    const result = await saveIntegrationSettings(body).catch(() => null);
    setSaving(false);
    if (!result) return setMessage({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setClear(new Set());
    setValues((current) =>
      Object.fromEntries(
        Object.entries(current).map(([k, v]) => [
          k,
          group.fields.find((f) => f.key === k)?.kind === "secret" ? "" : v,
        ]),
      ),
    );
    setMessage({ ok: true, text: "Đã lưu." });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        {group.fields.map((field) => {
          const cleared = clear.has(field.key);
          const status = cleared ? "Sẽ xoá khi lưu" : SOURCE[field.source ?? "null"];
          const hint = [field.hint, status].filter(Boolean).join(" · ");
          const common = {
            label: field.label,
            hint,
            className: field.kind === "textarea" ? "md:col-span-2" : undefined,
          };
          return (
            <div key={field.key} className={field.kind === "textarea" ? "md:col-span-2" : ""}>
              {field.kind === "select" ? (
                <SelectField
                  {...common}
                  value={values[field.key]}
                  onChange={(next) => setValues((c) => ({ ...c, [field.key]: next }))}
                  options={field.options ?? []}
                />
              ) : field.kind === "textarea" ? (
                <TextAreaField
                  {...common}
                  value={values[field.key]}
                  onChange={(next) => setValues((c) => ({ ...c, [field.key]: next }))}
                />
              ) : (
                <TextField
                  {...common}
                  type={field.kind === "secret" ? "password" : "text"}
                  autoComplete="off"
                  placeholder={
                    field.kind === "secret" && field.hasValue ? "Đã có, nhập để thay" : undefined
                  }
                  value={values[field.key]}
                  onChange={(next) => setValues((c) => ({ ...c, [field.key]: next }))}
                />
              )}
              {field.source === "admin" && (
                <button
                  type="button"
                  className="mt-1 text-xs text-muted-foreground underline"
                  onClick={() =>
                    setClear((current) => {
                      const next = new Set(current);
                      if (next.has(field.key)) next.delete(field.key);
                      else next.add(field.key);
                      return next;
                    })
                  }
                >
                  {cleared ? "Không xoá nữa" : "Xoá giá trị đã nhập"}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-muted-foreground" : "text-destructive"}`}
        >
          {message.text}
        </p>
      )}
      <div>
        <Button
          type="submit"
          disabled={saving}
          className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          {saving && <LoaderCircle aria-hidden className="animate-spin" />}
          Lưu {group.title}
        </Button>
      </div>
    </form>
  );
}
