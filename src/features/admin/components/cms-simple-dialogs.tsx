"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import type { CmsFaq, CmsPage } from "@/types/admin";
import { SelectField, TextAreaField, TextField } from "./form-fields";
import { AddRowButton, useCmsCall } from "./cms-ui";

function Footer({ busy }: { busy: boolean }) {
  return (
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
        {busy && <LoaderCircle aria-hidden className="animate-spin" />}
        Lưu
      </Button>
    </DialogFooter>
  );
}

function OpenButton({
  editing,
  addLabel,
  onClick,
}: {
  editing: boolean;
  addLabel: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className={editing ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
      onClick={onClick}
    >
      {editing ? <Pencil aria-hidden /> : <Plus aria-hidden />}
      {editing ? "Sửa" : addLabel}
    </Button>
  );
}

/** Thêm hoặc sửa tiêu đề trang tĩnh (khối nội dung của trang dựng ở trình dựng trang riêng) */
export function CmsPageDialog({ page }: { page: CmsPage | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(page?.title ?? "");
  const { busy, error, setError, call } = useCmsCall(() => router.refresh());
  return (
    <>
      <OpenButton
        editing={page !== null}
        addLabel="Thêm trang"
        onClick={() => {
          setTitle(page?.title ?? "");
          setOpen(true);
          setError("");
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={`${brandFont.className} sm:max-w-md`}>
          <DialogHeader>
            <DialogTitle>{page ? "Sửa trang" : "Thêm trang"}</DialogTitle>
            <DialogDescription>Tiêu đề dùng để chọn trang khi gắn vào mục menu.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void call({
                op: "save",
                resource: "cms-pages",
                id: page?.id ?? null,
                body: { title },
              }).then((ok) => ok && setOpen(false));
            }}
          >
            <TextField label="Tiêu đề" value={title} onChange={setTitle} />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Footer busy={busy} />
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

type QaRow = { question: string; answer: string };

/** Thêm hoặc sửa bộ hỏi đáp: tên, đường dẫn, nhóm, trạng thái và danh sách câu hỏi */
export function CmsFaqDialog({ faq }: { faq: CmsFaq | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: faq?.name ?? "",
    slug: faq?.slug ?? "",
    categories: faq?.categories.join(", ") ?? "",
    status: faq?.status ?? "draft",
  });
  const [items, setItems] = useState<QaRow[]>(faq?.items ?? [{ question: "", answer: "" }]);
  const { busy, error, setError, call } = useCmsCall(() => router.refresh());
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const edit = (index: number, patch: Partial<QaRow>) =>
    setItems((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <>
      <OpenButton
        editing={faq !== null}
        addLabel="Thêm bộ hỏi đáp"
        onClick={() => {
          setForm({
            name: faq?.name ?? "",
            slug: faq?.slug ?? "",
            categories: faq?.categories.join(", ") ?? "",
            status: faq?.status ?? "draft",
          });
          setItems(faq?.items ?? [{ question: "", answer: "" }]);
          setOpen(true);
          setError("");
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-2xl`}
        >
          <DialogHeader>
            <DialogTitle>{faq ? "Sửa bộ hỏi đáp" : "Thêm bộ hỏi đáp"}</DialogTitle>
            <DialogDescription>
              Chỉ bộ ở trạng thái Xuất bản mới hiện trên website và app.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void call({
                op: "save",
                resource: "cms-faqs",
                id: faq?.id ?? null,
                body: {
                  name: form.name,
                  slug: form.slug || null,
                  categories: form.categories
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean),
                  status: form.status,
                  items,
                },
              }).then((ok) => ok && setOpen(false));
            }}
          >
            <TextField label="Tên" value={form.name} onChange={(v) => set("name", v)} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Đường dẫn"
                hint="Để trống để tự tạo từ tên."
                value={form.slug}
                onChange={(v) => set("slug", v)}
              />
              <SelectField
                label="Trạng thái"
                value={form.status}
                options={[
                  { value: "draft", label: "Nháp" },
                  { value: "published", label: "Xuất bản" },
                ]}
                onChange={(v) => set("status", v)}
              />
            </div>
            <TextField
              label="Nhóm"
              hint="Ngăn cách bằng dấu phẩy."
              value={form.categories}
              onChange={(v) => set("categories", v)}
            />
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">Câu hỏi</h3>
              {items.map((row, index) => (
                <div key={index} className="flex flex-col gap-3 rounded-2xl border p-4">
                  <TextField
                    label={`Câu hỏi ${index + 1}`}
                    value={row.question}
                    onChange={(v) => edit(index, { question: v })}
                  />
                  <TextAreaField
                    label="Trả lời"
                    rows={3}
                    value={row.answer}
                    onChange={(v) => edit(index, { answer: v })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 self-end rounded-full px-3 text-sm"
                    aria-label={`Xoá câu hỏi ${index + 1}`}
                    onClick={() => setItems((rows) => rows.filter((_, i) => i !== index))}
                  >
                    <Trash2 aria-hidden />
                    Xoá
                  </Button>
                </div>
              ))}
              <AddRowButton
                onClick={() => setItems((rows) => [...rows, { question: "", answer: "" }])}
              >
                Thêm câu hỏi
              </AddRowButton>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Footer busy={busy} />
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
