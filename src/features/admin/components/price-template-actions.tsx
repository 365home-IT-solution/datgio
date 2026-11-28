"use client";

import { Copy, LoaderCircle, Power, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import {
  applyPriceTemplate,
  deletePriceTemplate,
  duplicatePriceTemplate,
  setPriceTemplateActive,
} from "@/app/admin/actions";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { brandFont } from "@/config/fonts";
import { PriceTemplateBoard } from "./price-template-board";

type Result = { ok: true } | { ok: false; message: string };

const PILL =
  "h-10 rounded-full border px-4 text-sm font-medium data-[state=on]:border-foreground data-[state=on]:bg-muted";

/** Thao tác trên một dòng của danh sách mẫu giá: áp vào sân, bật tắt, nhân bản, xoá */
export function PriceTemplateRowActions({
  id,
  name,
  isActive,
  courts,
}: {
  id: number;
  name: string;
  isActive: boolean;
  courts: { id: number; name: string }[];
}) {
  const [pending, setPending] = useState<"" | "toggle" | "copy" | "delete" | "apply">("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [mode, setMode] = useState<"replace" | "merge">("replace");
  const [done, setDone] = useState("");

  const run = async (kind: typeof pending, call: () => Promise<Result>) => {
    setPending(kind);
    setError("");
    const result = await call().catch(() => null);
    setPending("");
    if (!result) {
      setError("Không thực hiện được. Vui lòng thử lại.");
      return false;
    }
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    return true;
  };

  const apply = async () => {
    if (picked.length === 0) return setError("Chọn ít nhất một sân.");
    const ok = await run("apply", () =>
      applyPriceTemplate(id, { courtIds: picked, mode }).then((result) =>
        result.ok ? { ok: true as const } : result,
      ),
    );
    if (ok) {
      setDone(`Đã áp cho ${picked.length} sân.`);
      setPicked([]);
    }
  };

  return (
    <span className="flex flex-col items-end gap-1 md:items-start">
      <span className="flex flex-wrap items-center justify-end gap-2 md:justify-start">
        <Dialog
          open={applying}
          onOpenChange={(open) => {
            setApplying(open);
            setError("");
            setDone("");
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              disabled={!isActive || pending !== ""}
              className="h-9 rounded-full bg-foreground px-3 text-sm text-background hover:bg-foreground/90"
              aria-label={`Áp ${name} vào sân`}
            >
              <Wand2 aria-hidden />
              Áp vào sân
            </Button>
          </DialogTrigger>
          <DialogContent className={brandFont.className}>
            <DialogHeader>
              <DialogTitle>Áp mẫu vào sân</DialogTitle>
              <DialogDescription>
                Chép cột giá và khung giờ của &quot;{name}&quot; vào bảng giá chung và bảng giá
                riêng của các sân đã chọn. Đơn đã đặt giữ giá cũ.
              </DialogDescription>
            </DialogHeader>
            <ToggleGroup
              type="single"
              value={mode}
              onValueChange={(next) => next && setMode(next as "replace" | "merge")}
              className="flex-wrap justify-start gap-2"
              aria-label="Cách áp mẫu"
            >
              <ToggleGroupItem value="replace" className={PILL}>
                Thay thế
              </ToggleGroupItem>
              <ToggleGroupItem value="merge" className={PILL}>
                Gộp
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              {mode === "replace"
                ? "Sân chỉ còn đúng các khung giờ và cột giá của mẫu."
                : "Chỉ thêm hoặc cập nhật các khung giờ có trong mẫu, giữ các khung giờ khác của sân."}
            </p>
            <ul className="flex max-h-64 flex-col divide-y overflow-y-auto rounded-2xl border">
              {courts.map((court) => (
                <li key={court.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <Checkbox
                      checked={picked.includes(court.id)}
                      onCheckedChange={() =>
                        setPicked((current) =>
                          current.includes(court.id)
                            ? current.filter((item) => item !== court.id)
                            : [...current, court.id],
                        )
                      }
                    />
                    <span className="text-sm font-medium">{court.name}</span>
                  </label>
                </li>
              ))}
            </ul>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {done && <p className="text-sm text-muted-foreground">{done}</p>}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Đóng
                </Button>
              </DialogClose>
              <Button
                type="button"
                disabled={pending === "apply"}
                onClick={() => void apply()}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {pending === "apply" && <LoaderCircle aria-hidden className="animate-spin" />}
                Áp mẫu
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <PriceTemplateBoard id={id} name={name} isActive={isActive} courts={courts} />
        <Button
          type="button"
          variant="outline"
          disabled={pending !== ""}
          onClick={() => void run("toggle", () => setPriceTemplateActive(id, !isActive))}
          className="h-9 rounded-full px-3 text-sm"
          aria-label={isActive ? `Tắt ${name}` : `Bật ${name}`}
        >
          {pending === "toggle" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Power aria-hidden />
          )}
          {isActive ? "Tắt" : "Bật"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={pending !== ""}
          onClick={() => void run("copy", () => duplicatePriceTemplate(id))}
          className="size-9 rounded-full"
          aria-label={`Nhân bản ${name}`}
        >
          {pending === "copy" ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Copy aria-hidden />
          )}
        </Button>
        <Dialog open={deleting} onOpenChange={setDeleting}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={pending !== ""}
              className="size-9 rounded-full text-destructive"
              aria-label={`Xoá ${name}`}
            >
              <Trash2 aria-hidden />
            </Button>
          </DialogTrigger>
          <DialogContent className={brandFont.className}>
            <DialogHeader>
              <DialogTitle>Xoá mẫu giá?</DialogTitle>
              <DialogDescription>
                Mẫu &quot;{name}&quot; sẽ bị xoá. Sân đã áp mẫu giữ nguyên bảng giá.
              </DialogDescription>
            </DialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-11 rounded-full">
                  Giữ lại
                </Button>
              </DialogClose>
              <Button
                type="button"
                disabled={pending === "delete"}
                onClick={async () => {
                  if (await run("delete", () => deletePriceTemplate(id))) setDeleting(false);
                }}
                className="h-11 rounded-full bg-destructive text-white hover:bg-destructive/90"
              >
                {pending === "delete" && <LoaderCircle aria-hidden className="animate-spin" />}
                Xoá mẫu giá
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </span>
      {!applying && !deleting && error && (
        <span role="alert" className="max-w-64 text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
