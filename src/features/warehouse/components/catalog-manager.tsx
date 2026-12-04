"use client";

import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { removeCatalog, saveCatalog } from "@/features/warehouse/actions";
import type { WarehouseNamed } from "@/types/warehouse";

/**
 * Quản lý đơn vị tính hoặc nhóm vật tư (như WarehouseUnitResource, WarehouseCategoryResource của 365sport): thêm, đổi
 * tên, xoá. Mục đang có vật tư dùng thì backend từ chối xoá.
 */
export function CatalogManager({
  kind,
  title,
  description,
  rows,
}: {
  kind: "units" | "categories";
  title: string;
  description: string;
  rows: WarehouseNamed[];
}) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const start = (target: number | "new", current = "") => {
    setEditing(target);
    setName(current);
    setError("");
  };

  const save = async () => {
    if (name.trim() === "") return setError("Nhập tên.");
    setBusy(true);
    setError("");
    const result = await saveCatalog(kind, editing === "new" ? null : editing, name).catch(
      () => null,
    );
    setBusy(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setEditing(null);
  };

  const remove = async (id: number) => {
    setBusy(true);
    setError("");
    const result = await removeCatalog(kind, id).catch(() => null);
    setBusy(false);
    if (!result) return setError("Không xoá được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
  };

  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-background p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-full"
          disabled={busy}
          onClick={() => start("new")}
        >
          <Plus aria-hidden />
          Thêm
        </Button>
      </div>

      {editing !== null && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Tên"
            maxLength={150}
            autoFocus
            className="h-11 max-w-xs rounded-xl"
          />
          <Button type="submit" disabled={busy} className="h-11 rounded-full">
            {busy && <LoaderCircle aria-hidden className="animate-spin" />}
            Lưu
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Đóng"
            className="size-11 rounded-full"
            onClick={() => setEditing(null)}
          >
            <X aria-hidden />
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có mục nào.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{row.name}</span>
                <span className="text-xs text-muted-foreground">{row.itemCount ?? 0} vật tư</span>
              </span>
              <span className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Đổi tên ${row.name}`}
                  disabled={busy}
                  onClick={() => start(row.id, row.name)}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Xoá ${row.name}`}
                  disabled={busy}
                  onClick={() => void remove(row.id)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
