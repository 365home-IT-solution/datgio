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
import type { CmsBusiness, CmsFooterColumn, CmsFooterDetail, CmsFooterRow } from "@/types/admin";
import { AddRowButton, useCmsCall } from "./cms-ui";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";

type Option = { id: number; name: string };

function Actions({ busy }: { busy: boolean }) {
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

function Trigger({
  editing,
  label,
  onClick,
}: {
  editing: boolean;
  label: string;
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
      {editing ? "Sửa" : label}
    </Button>
  );
}

/** Thêm hoặc sửa thông tin một công ty (dùng trong cột "công ty" của chân trang) */
export function CmsBusinessDialog({ business }: { business: CmsBusiness | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: business?.name ?? "",
    slug: business?.slug ?? "",
    address: business?.address ?? "",
    phone: business?.phone ?? "",
    email: business?.email ?? "",
    website: business?.website ?? "",
    taxCode: business?.taxCode ?? "",
    image: business?.image ?? "",
    description: business?.description ?? "",
  });
  const { busy, error, setError, call } = useCmsCall(() => router.refresh());
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <>
      <Trigger
        editing={business !== null}
        label="Thêm công ty"
        onClick={() => {
          setForm({
            name: business?.name ?? "",
            slug: business?.slug ?? "",
            address: business?.address ?? "",
            phone: business?.phone ?? "",
            email: business?.email ?? "",
            website: business?.website ?? "",
            taxCode: business?.taxCode ?? "",
            image: business?.image ?? "",
            description: business?.description ?? "",
          });
          setOpen(true);
          setError("");
        }}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-xl`}
        >
          <DialogHeader>
            <DialogTitle>{business ? "Sửa công ty" : "Thêm công ty"}</DialogTitle>
            <DialogDescription>Hiển thị ở cột công ty của chân trang website.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void call({
                op: "save",
                resource: "cms-companies",
                id: business?.id ?? null,
                body: form,
              }).then((ok) => ok && setOpen(false));
            }}
          >
            <TextField label="Tên công ty" value={form.name} onChange={set("name")} />
            <TextField label="Địa chỉ" value={form.address} onChange={set("address")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Số điện thoại" value={form.phone} onChange={set("phone")} />
              <TextField label="Email" type="email" value={form.email} onChange={set("email")} />
              <TextField label="Website" value={form.website} onChange={set("website")} />
              <TextField label="Mã số thuế" value={form.taxCode} onChange={set("taxCode")} />
              <TextField
                label="Đường dẫn (slug)"
                value={form.slug}
                onChange={set("slug")}
                hint="Có thể để trống."
              />
              <TextField label="Logo (đường dẫn ảnh)" value={form.image} onChange={set("image")} />
            </div>
            <TextAreaField
              label="Giới thiệu"
              value={form.description}
              onChange={set("description")}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Actions busy={busy} />
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

const COLUMN_TYPES = [
  { value: "text", label: "Văn bản" },
  { value: "image", label: "Hình ảnh" },
  { value: "iframe", label: "Nhúng iframe" },
  { value: "google_map", label: "Bản đồ Google" },
  { value: "business", label: "Thông tin công ty" },
  { value: "menu", label: "Menu liên kết" },
  { value: "social_media", label: "Mạng xã hội" },
];

const blankColumn = (): CmsFooterColumn => ({
  title: "",
  contentType: "text",
  textContent: "",
  imageContent: "",
  iframeContent: "",
  googleMap: "",
  businessId: null,
  menuId: null,
  social: [],
});

/** Thêm hoặc sửa chân trang: tên, màu và các cột (mỗi cột một kiểu nội dung) */
export function CmsFooterDialog({
  footer,
  businesses,
  menus,
}: {
  footer: CmsFooterRow | null;
  businesses: Option[];
  menus: Option[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: footer?.name ?? "",
    isActive: footer?.isActive ?? false,
    titleColor: "",
    backgroundColor: "",
    baseColor: "",
  });
  const [columns, setColumns] = useState<CmsFooterColumn[]>([]);
  const { busy, error, setError, call } = useCmsCall(() => router.refresh());
  const editColumn = (index: number, patch: Partial<CmsFooterColumn>) =>
    setColumns((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const openDialog = async () => {
    setOpen(true);
    setError("");
    if (!footer) return;
    setLoading(true);
    const result = await cmsDetail("cms-footers", footer.id).catch(() => null);
    setLoading(false);
    if (!result || !result.ok) {
      return setError(result && !result.ok ? result.message : "Không tải được chân trang.");
    }
    const detail = result.data as CmsFooterDetail;
    setForm({
      name: detail.name,
      isActive: detail.isActive,
      titleColor: detail.titleColor ?? "",
      backgroundColor: detail.backgroundColor ?? "",
      baseColor: detail.baseColor ?? "",
    });
    setColumns(detail.columns);
  };

  const submit = () =>
    call({
      op: "save",
      resource: "cms-footers",
      id: footer?.id ?? null,
      body: {
        ...form,
        columns: columns.map((column) => ({
          ...column,
          social: column.contentType === "social_media" ? column.social : [],
        })),
      },
    }).then((ok) => ok && setOpen(false));

  return (
    <>
      <Trigger
        editing={footer !== null}
        label="Thêm chân trang"
        onClick={() => void openDialog()}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>{footer ? "Sửa chân trang" : "Thêm chân trang"}</DialogTitle>
            <DialogDescription>
              Chỉ một chân trang được bật; bật cái này thì các cái khác tự tắt.
            </DialogDescription>
          </DialogHeader>
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Đang tải...</p>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <TextField
                label="Tên chân trang"
                value={form.name}
                onChange={(name) => setForm((f) => ({ ...f, name }))}
              />
              <SwitchRow
                label="Đang bật"
                description="Hiển thị chân trang này trên website."
                checked={form.isActive}
                onCheckedChange={(isActive) => setForm((f) => ({ ...f, isActive }))}
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  label="Màu tiêu đề"
                  placeholder="#111827"
                  value={form.titleColor}
                  onChange={(titleColor) => setForm((f) => ({ ...f, titleColor }))}
                />
                <TextField
                  label="Màu nền"
                  placeholder="#ffffff"
                  value={form.backgroundColor}
                  onChange={(backgroundColor) => setForm((f) => ({ ...f, backgroundColor }))}
                />
                <TextField
                  label="Màu chữ"
                  placeholder="#4b5563"
                  value={form.baseColor}
                  onChange={(baseColor) => setForm((f) => ({ ...f, baseColor }))}
                />
              </div>

              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">Các cột ({columns.length}/8)</h3>
                {columns.map((column, index) => (
                  <div key={index} className="flex flex-col gap-3 rounded-2xl border p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <TextField
                        label="Tiêu đề cột"
                        value={column.title}
                        onChange={(title) => editColumn(index, { title })}
                      />
                      <SelectField
                        label="Kiểu nội dung"
                        value={column.contentType}
                        onChange={(contentType) => editColumn(index, { contentType })}
                        options={COLUMN_TYPES}
                      />
                    </div>
                    <ColumnBody
                      column={column}
                      businesses={businesses}
                      menus={menus}
                      onChange={(patch) => editColumn(index, patch)}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 rounded-full px-3 text-sm"
                        aria-label="Xoá cột"
                        onClick={() => setColumns((rows) => rows.filter((_, i) => i !== index))}
                      >
                        <Trash2 aria-hidden />
                        Xoá cột
                      </Button>
                    </div>
                  </div>
                ))}
                {columns.length < 8 && (
                  <AddRowButton onClick={() => setColumns((rows) => [...rows, blankColumn()])}>
                    Thêm cột
                  </AddRowButton>
                )}
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Actions busy={busy} />
            </form>
          )}
          {loading && error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ColumnBody({
  column,
  businesses,
  menus,
  onChange,
}: {
  column: CmsFooterColumn;
  businesses: Option[];
  menus: Option[];
  onChange: (patch: Partial<CmsFooterColumn>) => void;
}) {
  switch (column.contentType) {
    case "text":
      return (
        <TextAreaField
          label="Nội dung"
          value={column.textContent ?? ""}
          onChange={(textContent) => onChange({ textContent })}
          hint="Văn bản thuần, xuống dòng được giữ nguyên."
        />
      );
    case "image":
      return (
        <TextField
          label="Đường dẫn ảnh"
          value={column.imageContent ?? ""}
          onChange={(imageContent) => onChange({ imageContent })}
        />
      );
    case "iframe":
      return (
        <TextField
          label="Địa chỉ nhúng (https://...)"
          value={column.iframeContent ?? ""}
          onChange={(iframeContent) => onChange({ iframeContent })}
        />
      );
    case "google_map":
      return (
        <TextField
          label="Địa chỉ nhúng Google Maps (https://www.google.com/maps/embed?...)"
          value={column.googleMap ?? ""}
          onChange={(googleMap) => onChange({ googleMap })}
        />
      );
    case "business":
      return (
        <SelectField
          label="Công ty"
          value={column.businessId ? String(column.businessId) : ""}
          onChange={(value) => onChange({ businessId: value ? Number(value) : null })}
          options={businesses.map((item) => ({ value: String(item.id), label: item.name }))}
        />
      );
    case "menu":
      return (
        <SelectField
          label="Menu"
          value={column.menuId ? String(column.menuId) : ""}
          onChange={(value) => onChange({ menuId: value ? Number(value) : null })}
          options={menus.map((item) => ({ value: String(item.id), label: item.name }))}
        />
      );
    default:
      return (
        <div className="flex flex-col gap-2">
          {column.social.map((item, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
              <TextField
                label="Mạng xã hội"
                value={item.platform}
                onChange={(platform) =>
                  onChange({
                    social: column.social.map((s, j) => (j === i ? { ...s, platform } : s)),
                  })
                }
              />
              <TextField
                label="Liên kết"
                value={item.url}
                onChange={(url) =>
                  onChange({ social: column.social.map((s, j) => (j === i ? { ...s, url } : s)) })
                }
              />
              <Button
                type="button"
                variant="outline"
                aria-label="Xoá mạng xã hội"
                className="mt-auto h-12 rounded-xl"
                onClick={() => onChange({ social: column.social.filter((_, j) => j !== i) })}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <AddRowButton
            onClick={() =>
              onChange({ social: [...column.social, { platform: "", icon: null, url: "" }] })
            }
          >
            Thêm mạng xã hội
          </AddRowButton>
        </div>
      );
  }
}
