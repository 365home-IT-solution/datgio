"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cmsDetail } from "@/app/admin/actions";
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
import type { CmsEmailSetting, CmsFormDetail, CmsFormField, CmsFormRow } from "@/types/admin";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { AddRowButton, toInt, useCmsCall } from "./cms-ui";

const TYPES = [
  { value: "text", label: "Văn bản ngắn" },
  { value: "email", label: "Email" },
  { value: "textarea", label: "Văn bản dài" },
  { value: "select", label: "Danh sách chọn" },
  { value: "radio", label: "Chọn một (radio)" },
  { value: "tel", label: "Số điện thoại" },
];

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

type FieldRow = Omit<CmsFormField, "minLength" | "maxLength" | "options"> & {
  options: string;
  minLength: string;
  maxLength: string;
};
const toRow = (field: CmsFormField): FieldRow => ({
  ...field,
  options: field.options ?? "",
  minLength: field.minLength === null ? "" : String(field.minLength),
  maxLength: field.maxLength === null ? "" : String(field.maxLength),
});
const blankField = (): FieldRow => ({
  type: "text",
  label: "",
  name: "",
  options: "",
  isRequired: false,
  minLength: "",
  maxLength: "",
});
const blankMail = (): CmsEmailSetting => ({
  toEmail: "",
  fromEmail: "",
  subject: "",
  additionalHeaders: "",
  messageBody: "",
});

/** Thêm biểu mẫu hoặc sửa biểu mẫu: trường nhập, thông báo sau khi gửi, email nhận; chi tiết tải khi mở */
export function CmsFormDialog({ form }: { form: CmsFormRow | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState({
    name: form?.name ?? "",
    submitButtonText: "Gửi",
    successMessage: "",
    errorMessage: "",
  });
  const [fields, setFields] = useState<FieldRow[]>([{ ...blankField() }]);
  const [mails, setMails] = useState<CmsEmailSetting[]>([]);
  const { busy, error, setError, call } = useCmsCall(() => router.refresh());

  const show = async () => {
    setOpen(true);
    setError("");
    if (!form) return;
    setLoading(true);
    const result = await cmsDetail("cms-forms", form.id).catch(() => null);
    setLoading(false);
    if (!result || !result.ok)
      return setError(result && !result.ok ? result.message : "Không tải được biểu mẫu.");
    const detail = result.data as CmsFormDetail;
    setInfo({
      name: detail.name,
      submitButtonText: detail.submitButtonText,
      successMessage: detail.successMessage ?? "",
      errorMessage: detail.errorMessage ?? "",
    });
    setFields(detail.fields.map(toRow));
    setMails(detail.emailSettings);
  };

  const editField = (index: number, patch: Partial<FieldRow>) =>
    setFields((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const editMail = (index: number, patch: Partial<CmsEmailSetting>) =>
    setMails((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const submit = () =>
    call({
      op: "save",
      resource: "cms-forms",
      id: form?.id ?? null,
      body: {
        name: info.name,
        submitButtonText: info.submitButtonText,
        successMessage: info.successMessage || null,
        errorMessage: info.errorMessage || null,
        fields: fields.map((row) => ({
          id: row.id ?? null,
          type: row.type,
          label: row.label,
          name: row.name || slug(row.label),
          options: row.options || null,
          isRequired: row.isRequired,
          minLength: toInt(row.minLength),
          maxLength: toInt(row.maxLength),
        })),
        emailSettings: mails.map((mail) => ({
          id: mail.id ?? null,
          toEmail: mail.toEmail,
          fromEmail: mail.fromEmail,
          subject: mail.subject,
          additionalHeaders: mail.additionalHeaders || null,
          messageBody: mail.messageBody,
        })),
      },
    }).then((ok) => ok && setOpen(false));

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={form ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        onClick={() => void show()}
      >
        {form ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {form ? "Sửa" : "Thêm biểu mẫu"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>{form ? "Sửa biểu mẫu" : "Thêm biểu mẫu"}</DialogTitle>
            <DialogDescription>
              Website và app lấy các trường này để dựng biểu mẫu. Xoá một trường sẽ xoá luôn giá trị
              đã nhập ở trường đó trong các lượt gửi cũ.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {loading ? (
              <p className="text-sm text-muted-foreground">Đang tải…</p>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Tên biểu mẫu"
                    value={info.name}
                    onChange={(v) => setInfo((s) => ({ ...s, name: v }))}
                  />
                  <TextField
                    label="Chữ trên nút Gửi"
                    value={info.submitButtonText}
                    onChange={(v) => setInfo((s) => ({ ...s, submitButtonText: v }))}
                  />
                  <TextField
                    label="Thông báo khi gửi thành công"
                    value={info.successMessage}
                    onChange={(v) => setInfo((s) => ({ ...s, successMessage: v }))}
                  />
                  <TextField
                    label="Thông báo khi gửi lỗi"
                    value={info.errorMessage}
                    onChange={(v) => setInfo((s) => ({ ...s, errorMessage: v }))}
                  />
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold">Các trường</h3>
                  {fields.map((row, index) => (
                    <div
                      key={row.id ?? `new-${index}`}
                      className="flex flex-col gap-3 rounded-2xl border p-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <SelectField
                          label="Loại"
                          value={row.type}
                          options={TYPES}
                          onChange={(v) => editField(index, { type: v })}
                        />
                        <TextField
                          label="Tiêu đề"
                          value={row.label}
                          onChange={(v) =>
                            editField(index, {
                              label: v,
                              ...(!row.id &&
                                (!row.name || row.name === slug(row.label)) && { name: slug(v) }),
                            })
                          }
                        />
                        <TextField
                          label="Tên trường"
                          hint="Chữ thường, số, gạch ngang"
                          value={row.name}
                          onChange={(v) => editField(index, { name: v })}
                        />
                      </div>
                      {(row.type === "select" || row.type === "radio") && (
                        <TextField
                          label="Các tuỳ chọn"
                          hint="Ngăn cách bằng dấu gạch đứng, ví dụ A|B|C"
                          value={row.options}
                          onChange={(v) => editField(index, { options: v })}
                        />
                      )}
                      <div className="grid items-end gap-3 sm:grid-cols-3">
                        <TextField
                          label="Độ dài tối thiểu"
                          inputMode="numeric"
                          value={row.minLength}
                          onChange={(v) => editField(index, { minLength: v })}
                        />
                        <TextField
                          label="Độ dài tối đa"
                          inputMode="numeric"
                          value={row.maxLength}
                          onChange={(v) => editField(index, { maxLength: v })}
                        />
                        <SwitchRow
                          label="Bắt buộc"
                          checked={row.isRequired}
                          onCheckedChange={(v) => editField(index, { isRequired: v })}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 self-end rounded-full px-3 text-sm"
                        aria-label={`Xoá trường ${index + 1}`}
                        onClick={() => setFields((rows) => rows.filter((_, i) => i !== index))}
                      >
                        <Trash2 aria-hidden />
                        Xoá
                      </Button>
                    </div>
                  ))}
                  <AddRowButton onClick={() => setFields((rows) => [...rows, blankField()])}>
                    Thêm trường
                  </AddRowButton>
                </div>

                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold">Email nhận thông báo</h3>
                  {mails.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      Chưa cấu hình email nhận. Các lượt gửi vẫn lưu ở mục Lượt gửi biểu mẫu.
                    </p>
                  )}
                  {mails.map((mail, index) => (
                    <div
                      key={mail.id ?? `mail-${index}`}
                      className="flex flex-col gap-3 rounded-2xl border p-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <TextField
                          label="Email nhận"
                          type="email"
                          value={mail.toEmail}
                          onChange={(v) => editMail(index, { toEmail: v })}
                        />
                        <TextField
                          label="Email gửi"
                          type="email"
                          value={mail.fromEmail}
                          onChange={(v) => editMail(index, { fromEmail: v })}
                        />
                      </div>
                      <TextField
                        label="Tiêu đề email"
                        value={mail.subject}
                        onChange={(v) => editMail(index, { subject: v })}
                      />
                      <TextAreaField
                        label="Nội dung email"
                        value={mail.messageBody}
                        onChange={(v) => editMail(index, { messageBody: v })}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 self-end rounded-full px-3 text-sm"
                        aria-label={`Xoá email ${index + 1}`}
                        onClick={() => setMails((rows) => rows.filter((_, i) => i !== index))}
                      >
                        <Trash2 aria-hidden />
                        Xoá
                      </Button>
                    </div>
                  ))}
                  <AddRowButton onClick={() => setMails((rows) => [...rows, blankMail()])}>
                    Thêm email nhận
                  </AddRowButton>
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={busy || loading}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {busy && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
