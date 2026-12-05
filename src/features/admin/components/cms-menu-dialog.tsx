"use client";

import {
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cmsCall, cmsDetail } from "@/app/admin/actions";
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
import type { CmsMenuDetail, CmsMenuNode, CmsMenuRow, CmsPageOption } from "@/types/admin";
import { SelectField, SwitchRow, TextField } from "./form-fields";

const MAX_DEPTH = 3;
const TARGETS = [
  { value: "_self", label: "Cùng tab" },
  { value: "_blank", label: "Tab mới" },
  { value: "_parent", label: "Khung cha" },
  { value: "_top", label: "Toàn cửa sổ" },
];
const blank = (): CmsMenuNode => ({
  title: "",
  url: "",
  target: "_self",
  pageId: null,
  children: [],
});

type Path = number[];

/** Sửa một nút theo đường đi (chỉ số từng tầng), trả về cây mới */
function update(
  nodes: CmsMenuNode[],
  path: Path,
  change: (list: CmsMenuNode[], index: number) => CmsMenuNode[],
): CmsMenuNode[] {
  const [head, ...rest] = path;
  if (head === undefined) return nodes;
  if (rest.length === 0) return change(nodes, head);
  return nodes.map((node, i) =>
    i === head ? { ...node, children: update(node.children, rest, change) } : node,
  );
}

function Branch({
  nodes,
  path,
  pages,
  onChange,
}: {
  nodes: CmsMenuNode[];
  path: Path;
  pages: CmsPageOption[];
  onChange: (path: Path, change: (list: CmsMenuNode[], index: number) => CmsMenuNode[]) => void;
}) {
  const depth = path.length + 1;
  return (
    <ul className="flex flex-col gap-3">
      {nodes.map((node, index) => {
        const here = [...path, index];
        const patch = (next: Partial<CmsMenuNode>) =>
          onChange(here, (list, i) =>
            list.map((item, k) => (k === i ? { ...item, ...next } : item)),
          );
        const move = (by: -1 | 1) =>
          onChange(here, (list, i) => {
            const target = i + by;
            if (target < 0 || target >= list.length) return list;
            const copy = [...list];
            [copy[i], copy[target]] = [copy[target]!, copy[i]!];
            return copy;
          });
        return (
          <li key={index} className="flex flex-col gap-3 rounded-2xl border p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={`Tên mục (tầng ${depth})`}
                value={node.title}
                onChange={(v) => patch({ title: v })}
              />
              <TextField
                label="Liên kết"
                hint="/duong-dan, https://..., #, mailto:, tel:"
                value={node.url ?? ""}
                onChange={(v) => patch({ url: v })}
              />
              <SelectField
                label="Mở trong"
                value={node.target}
                options={TARGETS}
                onChange={(v) => patch({ target: v })}
              />
              <SelectField
                label="Trang tĩnh (không bắt buộc)"
                value={node.pageId ? String(node.pageId) : ""}
                clearLabel="Không gắn trang"
                placeholder="Không gắn trang"
                options={pages.map((p) => ({ value: String(p.id), label: p.title }))}
                onChange={(v) => patch({ pageId: v ? Number(v) : null })}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-3 text-sm"
                aria-label="Đưa lên"
                disabled={index === 0}
                onClick={() => move(-1)}
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-3 text-sm"
                aria-label="Đưa xuống"
                disabled={index === nodes.length - 1}
                onClick={() => move(1)}
              >
                <ArrowDown aria-hidden />
              </Button>
              {depth < MAX_DEPTH && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 rounded-full px-3 text-sm"
                  onClick={() => patch({ children: [...node.children, blank()] })}
                >
                  <CornerDownRight aria-hidden />
                  Thêm mục con
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-full px-3 text-sm"
                aria-label="Xoá mục"
                onClick={() => onChange(here, (list, i) => list.filter((_, k) => k !== i))}
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
            {node.children.length > 0 && (
              <div className="border-l-2 pl-3">
                <Branch nodes={node.children} path={here} pages={pages} onChange={onChange} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Thêm menu hoặc sửa menu: tên, hiển thị, các vị trí và cây mục (tối đa 3 tầng); chi tiết tải khi mở */
export function CmsMenuDialog({
  menu,
  pages,
}: {
  menu: CmsMenuRow | null;
  pages: CmsPageOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: menu?.name ?? "",
    isVisible: menu?.isVisible ?? true,
    locations: menu?.locations.join(", ") ?? "",
  });
  const [items, setItems] = useState<CmsMenuNode[]>([]);

  const show = async () => {
    setOpen(true);
    setError("");
    if (!menu) return;
    setLoading(true);
    const result = await cmsDetail("cms-menus", menu.id).catch(() => null);
    setLoading(false);
    if (!result || !result.ok)
      return setError(result && !result.ok ? result.message : "Không tải được menu.");
    const detail = result.data as CmsMenuDetail;
    setItems(detail.items);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const saved = await cmsCall({
        op: "save",
        resource: "cms-menus",
        id: menu?.id ?? null,
        body: {
          name: form.name,
          isVisible: form.isVisible,
          locations: form.locations
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        },
      });
      if (!saved.ok) return setError(saved.message);
      const id = (saved.data as CmsMenuDetail).id;
      const strip = (list: CmsMenuNode[]): unknown[] =>
        list.map((node) => ({
          title: node.title,
          url: node.url?.trim() || null,
          target: node.target,
          pageId: node.pageId,
          children: strip(node.children),
        }));
      const result = await cmsCall({ op: "menuItems", id, body: { items: strip(items) } });
      if (!result.ok) return setError(`Đã lưu menu nhưng chưa lưu được các mục: ${result.message}`);
      setOpen(false);
      router.refresh();
    } catch {
      setError("Không lưu được. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={menu ? "h-9 rounded-full px-3 text-sm" : "h-10 rounded-full"}
        onClick={() => void show()}
      >
        {menu ? <Pencil aria-hidden /> : <Plus aria-hidden />}
        {menu ? "Sửa" : "Thêm menu"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className={`${brandFont.className} max-h-[90dvh] overflow-y-auto sm:max-w-3xl`}
        >
          <DialogHeader>
            <DialogTitle>{menu ? "Sửa menu" : "Thêm menu"}</DialogTitle>
            <DialogDescription>
              Gắn menu vào vị trí (vd header, footer) để website và app lấy ra hiển thị. Mỗi vị trí
              chỉ có một menu: gắn sang menu này thì tự gỡ khỏi menu cũ.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <TextField
              label="Tên menu"
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            />
            <TextField
              label="Vị trí hiển thị"
              hint="Chữ thường, ngăn cách bằng dấu phẩy. Ví dụ: header, footer"
              value={form.locations}
              onChange={(v) => setForm((f) => ({ ...f, locations: v }))}
            />
            <SwitchRow
              label="Hiển thị"
              description="Menu ẩn sẽ không trả ra cho website và app."
              checked={form.isVisible}
              onCheckedChange={(v) => setForm((f) => ({ ...f, isVisible: v }))}
            />
            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold">Các mục menu</h3>
              {loading ? (
                <p className="text-sm text-muted-foreground">Đang tải…</p>
              ) : (
                <>
                  <Branch
                    nodes={items}
                    path={[]}
                    pages={pages}
                    onChange={(path, change) => setItems((tree) => update(tree, path, change))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 self-start rounded-full"
                    onClick={() => setItems((tree) => [...tree, blank()])}
                  >
                    <Plus aria-hidden />
                    Thêm mục
                  </Button>
                </>
              )}
            </div>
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
