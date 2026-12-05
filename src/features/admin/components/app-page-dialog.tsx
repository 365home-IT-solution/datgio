"use client";

import { ArrowDown, ArrowUp, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteAppPage, saveAppPage } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import type { AppPage, AppPageBlock, AppPageLayout, AppPageOptions } from "@/types/admin";
import { SelectField, SwitchRow, TextAreaField, TextField } from "./form-fields";

type ListBlock = Extract<AppPageBlock, { type: "court_list" | "promotion_list" }>;

const LAYOUTS: { value: AppPageLayout; label: string }[] = [
  { value: "horizontal_scroll", label: "Cuộn ngang" },
  { value: "grid", label: "Lưới" },
  { value: "list", label: "Danh sách dọc" },
];
const SOURCES = [
  { value: "fixed", label: "Chọn tay từng sân" },
  { value: "featured", label: "Sân nổi bật" },
  { value: "by_region", label: "Theo khu vực của khách" },
];
const BLOCK_NAME = {
  banner: "Banner",
  court_list: "Danh sách sân",
  promotion_list: "Khuyến mãi",
} as const;

const listDefaults = {
  title: null,
  subtitle: null,
  layout: "horizontal_scroll" as const,
  showArrow: true,
  viewAllUrl: null,
  limit: 10,
};

function CheckList({
  items,
  selected,
  onChange,
}: {
  items: { id: number; label: string }[];
  selected: number[];
  onChange: (ids: number[]) => void;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Chưa có mục nào để chọn.</p>;
  }
  return (
    <ul className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-xl border p-3">
      {items.map((item) => (
        <li key={item.id}>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={selected.includes(item.id)}
              onCheckedChange={(on) =>
                onChange(on ? [...selected, item.id] : selected.filter((id) => id !== item.id))
              }
            />
            <span className="min-w-0 truncate">{item.label}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/**
 * Thêm hoặc sửa trang app (như AppPageResource của 365Home): ghép các khối theo thứ tự, mỗi khối là banner, danh sách
 * sân hoặc khuyến mãi. Trang `home` là trang chủ của app và website; app đọc trang đã ghép qua `GET /public/app-pages/:slug`.
 */
export function AppPageDialog({
  page,
  options,
}: {
  page: AppPage | null;
  options: AppPageOptions;
}) {
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [name, setName] = useState(page?.name ?? "");
  const [description, setDescription] = useState(page?.description ?? "");
  const [isActive, setIsActive] = useState(page?.isActive ?? true);
  const [blocks, setBlocks] = useState<AppPageBlock[]>(page?.blocks ?? []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isHome = page?.slug === "home";

  const patch = (index: number, next: Partial<AppPageBlock>) =>
    setBlocks((current) =>
      current.map((block, i) => (i === index ? ({ ...block, ...next } as AppPageBlock) : block)),
    );
  const move = (index: number, by: -1 | 1) =>
    setBlocks((current) => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveAppPage(page?.id ?? null, {
      slug: slug.trim(),
      name: name.trim(),
      description: description.trim(),
      isActive,
      blocks: blocks.map((block) =>
        block.type === "banner"
          ? block
          : {
              ...block,
              title: block.title ?? "",
              subtitle: block.subtitle ?? "",
              viewAllUrl: block.viewAllUrl ?? "",
            },
      ),
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được trang. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const remove = async () => {
    if (!page || !window.confirm(`Xoá trang ${page.name}?`)) return;
    setSaving(true);
    const result = await deleteAppPage(page.id).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
  };

  const listFields = (block: ListBlock, index: number) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Tiêu đề khối"
        value={block.title ?? ""}
        onChange={(title) => patch(index, { title })}
        maxLength={255}
      />
      <TextField
        label="Tiêu đề phụ"
        value={block.subtitle ?? ""}
        onChange={(subtitle) => patch(index, { subtitle })}
        maxLength={255}
      />
      <SelectField
        label="Kiểu hiển thị"
        value={block.layout}
        onChange={(layout) => patch(index, { layout: layout as AppPageLayout })}
        options={LAYOUTS}
      />
      <TextField
        label="Số mục tối đa"
        inputMode="numeric"
        value={String(block.limit)}
        onChange={(next) =>
          patch(index, { limit: Math.min(30, Number(next.replace(/\D/g, "")) || 1) })
        }
      />
      <TextField
        label="Đường dẫn Xem tất cả"
        value={block.viewAllUrl ?? ""}
        onChange={(viewAllUrl) => patch(index, { viewAllUrl })}
        maxLength={255}
      />
      <SwitchRow
        label="Hiện mũi tên"
        checked={block.showArrow}
        onCheckedChange={(showArrow) => patch(index, { showArrow })}
      />
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {page ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa trang ${page.name}`}
          >
            <Pencil aria-hidden />
            Sửa
          </Button>
        ) : (
          <Button
            type="button"
            className="h-10 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
          >
            <Plus aria-hidden />
            Thêm trang
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
      >
        <DialogHeader>
          <DialogTitle>{page ? "Sửa trang app" : "Thêm trang app"}</DialogTitle>
          <DialogDescription>
            Ghép các khối theo thứ tự hiện trên app và website. Khối rỗng (hết banner, sân hoặc
            khuyến mãi) tự ẩn.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Tên trang" value={name} onChange={setName} maxLength={255} />
            <TextField
              label="Mã trang"
              value={slug}
              onChange={(next) => setSlug(next.toLowerCase())}
              maxLength={100}
              disabled={isHome}
              hint={
                isHome
                  ? "Trang chủ giữ mã home."
                  : "Chữ thường, số, gạch ngang. Dùng ở địa chỉ API."
              }
            />
          </div>
          <TextAreaField
            label="Mô tả"
            value={description}
            onChange={setDescription}
            rows={2}
            maxLength={2000}
          />
          <SwitchRow
            label="Đang bật"
            description={isHome ? "Trang chủ luôn bật." : "Tắt thì app không đọc được trang này."}
            checked={isActive}
            onCheckedChange={setIsActive}
          />

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">Các khối ({blocks.length})</h3>
            {blocks.length === 0 && (
              <p className="text-sm text-muted-foreground">Chưa có khối nào. Thêm khối bên dưới.</p>
            )}
            {blocks.map((block, index) => (
              <section key={index} className="flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {index + 1}. {BLOCK_NAME[block.type]}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9 rounded-full p-0"
                    aria-label="Chuyển lên"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9 rounded-full p-0"
                    aria-label="Chuyển xuống"
                    disabled={index === blocks.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="size-9 rounded-full p-0"
                    aria-label="Xoá khối"
                    onClick={() => setBlocks((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                {block.type === "banner" && (
                  <CheckList
                    items={options.banners.map((b) => ({
                      id: b.id,
                      label: `${b.title}${b.isActive ? "" : " (đang tắt)"}`,
                    }))}
                    selected={block.bannerIds}
                    onChange={(bannerIds) => patch(index, { bannerIds })}
                  />
                )}
                {block.type !== "banner" && listFields(block, index)}
                {block.type === "court_list" && (
                  <>
                    <SelectField
                      label="Nguồn sân"
                      value={block.source}
                      onChange={(source) =>
                        patch(index, { source: source as "fixed" | "featured" | "by_region" })
                      }
                      options={SOURCES}
                    />
                    {block.source === "fixed" && (
                      <CheckList
                        items={options.courts.map((c) => ({ id: c.id, label: c.name }))}
                        selected={block.courtIds}
                        onChange={(courtIds) => patch(index, { courtIds })}
                      />
                    )}
                  </>
                )}
              </section>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-full"
                onClick={() => setBlocks((c) => [...c, { type: "banner", bannerIds: [] }])}
              >
                <Plus aria-hidden />
                Banner
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-full"
                onClick={() =>
                  setBlocks((c) => [
                    ...c,
                    { type: "court_list", ...listDefaults, source: "fixed", courtIds: [] },
                  ])
                }
              >
                <Plus aria-hidden />
                Danh sách sân
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-full"
                onClick={() =>
                  setBlocks((c) => [...c, { type: "promotion_list", ...listDefaults }])
                }
              >
                <Plus aria-hidden />
                Khuyến mãi
              </Button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="sm:justify-between">
            {page && !isHome ? (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                className="h-11 rounded-full text-destructive"
                onClick={() => void remove()}
              >
                Xoá trang
              </Button>
            ) : (
              <span />
            )}
            <span className="flex gap-2">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="submit"
                disabled={saving}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu trang
              </Button>
            </span>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
