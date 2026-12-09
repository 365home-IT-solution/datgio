"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { sendCmsForm } from "@/features/site-content/form-actions";
import type { CmsForm as CmsFormData } from "@/services/backend/public-content";

const optionsOf = (raw: unknown): string[] =>
  typeof raw === "string"
    ? raw
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

/** Dựng biểu mẫu từ định nghĩa trường của CMS (text, email, tel, textarea, select, radio). */
export function CmsForm({ form }: { form: CmsFormData }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const set = (name: string, value: string) =>
    setValues((current) => ({ ...current, [name]: value }));

  const submit = () => {
    setResult(null);
    startTransition(async () => {
      const response = await sendCmsForm(form.id, values);
      setResult(response);
      if (response.ok) setValues({});
    });
  };

  if (result?.ok) {
    return (
      <p role="status" className="rounded-2xl border bg-card p-6">
        {form.successMessage || result.message}
      </p>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {form.fields.map((field) => {
        const id = `cms-${form.id}-${field.name}`;
        const value = values[field.name] ?? "";
        const common = {
          id,
          name: field.name,
          required: field.isRequired,
          value,
        };
        return (
          <div key={field.name} className="space-y-2">
            <Label htmlFor={id}>
              {field.label}
              {field.isRequired && <span aria-hidden> *</span>}
            </Label>
            {field.type === "textarea" ? (
              <Textarea
                {...common}
                rows={5}
                minLength={field.minLength ?? undefined}
                maxLength={field.maxLength ?? 5000}
                onChange={(event) => set(field.name, event.target.value)}
                className="rounded-xl"
              />
            ) : field.type === "select" ? (
              <select
                {...common}
                onChange={(event) => set(field.name, event.target.value)}
                className="h-10 w-full rounded-xl border bg-background px-3 text-sm"
              >
                <option value="">Chọn</option>
                {optionsOf(field.options).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : field.type === "radio" ? (
              <div role="radiogroup" aria-labelledby={id} className="space-y-1">
                {optionsOf(field.options).map((option) => (
                  <label key={option} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={field.name}
                      value={option}
                      checked={value === option}
                      required={field.isRequired}
                      onChange={() => set(field.name, option)}
                    />
                    {option}
                  </label>
                ))}
              </div>
            ) : (
              <Input
                {...common}
                type={field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"}
                inputMode={field.type === "tel" ? "tel" : undefined}
                minLength={field.minLength ?? undefined}
                maxLength={field.maxLength ?? 5000}
                onChange={(event) => set(field.name, event.target.value)}
                className="h-10 rounded-xl"
              />
            )}
          </div>
        );
      })}
      {result && !result.ok && (
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11 rounded-xl px-6">
        {pending ? "Đang gửi..." : (form.submitButtonText ?? "Gửi")}
      </Button>
    </form>
  );
}
