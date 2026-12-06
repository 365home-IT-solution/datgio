"use client";

import { LoaderCircle, MapPinned } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getStaffScope, saveStaffScope } from "@/app/admin/actions";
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
import { Label } from "@/components/ui/label";
import { brandFont } from "@/config/fonts";
import type { StaffUser } from "@/types/admin";
import { SwitchRow } from "./form-fields";

/**
 * Phạm vi dữ liệu của một nhân viên (như UserBranchPermission và DataScope của 365sport): chọn các cơ sở được xem, không
 * chọn cơ sở nào là xem mọi cơ sở; có thể giới hạn chỉ xem đơn do chính họ tạo. Chỉ áp cho vai trò hạn chế, vai trò toàn
 * quyền luôn thấy tất cả.
 */
export function StaffScopeDialog({
  user,
  courts,
}: {
  user: StaffUser;
  courts: { id: number; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [onlyOwn, setOnlyOwn] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void getStaffScope(user.id)
      .then((result) => {
        if (!alive) return;
        setLoading(false);
        if (result.ok) {
          setPicked(new Set(result.data.courtIds));
          setOnlyOwn(result.data.onlyOwnBookings);
        } else setError(result.message);
      })
      .catch(() => alive && setError("Không tải được phạm vi."));
    return () => {
      alive = false;
    };
  }, [open, user.id]);

  const submit = async () => {
    setSaving(true);
    setError("");
    const result = await saveStaffScope(user.id, {
      courtIds: [...picked],
      onlyOwnBookings: onlyOwn,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setOpen(false);
    router.refresh();
  };

  const name = user.fullName ?? user.email ?? "nhân viên";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setLoading(true);
          setError("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-full px-3 text-sm"
          aria-label={`Phạm vi dữ liệu của ${name}`}
        >
          <MapPinned aria-hidden />
          {user.courtCount > 0 ? `${user.courtCount} cơ sở` : "Mọi cơ sở"}
          {user.onlyOwnBookings ? " · đơn của mình" : ""}
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} max-h-[90dvh] overflow-y-auto`}>
        <DialogHeader>
          <DialogTitle>Phạm vi dữ liệu của {name}</DialogTitle>
          <DialogDescription>
            Chỉ áp cho nhân viên có vai trò hạn chế. Không chọn cơ sở nào là xem được mọi cơ sở. Đổi
            xong có hiệu lực trong vài chục giây.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <LoaderCircle aria-label="Đang tải" className="mx-auto my-6 animate-spin" />
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Cơ sở được xem</legend>
              {courts.map((court) => (
                <div key={court.id} className="flex items-center gap-3">
                  <Checkbox
                    id={`scope-court-${user.id}-${court.id}`}
                    checked={picked.has(court.id)}
                    onCheckedChange={(on) =>
                      setPicked((current) => {
                        const next = new Set(current);
                        if (on === true) next.add(court.id);
                        else next.delete(court.id);
                        return next;
                      })
                    }
                  />
                  <Label htmlFor={`scope-court-${user.id}-${court.id}`} className="font-normal">
                    {court.name}
                  </Label>
                </div>
              ))}
              {courts.length === 0 && (
                <p className="text-sm text-muted-foreground">Chưa có cơ sở nào.</p>
              )}
              <Button
                type="button"
                variant="outline"
                className="h-8 self-start rounded-full px-3 text-xs"
                onClick={() => setPicked(new Set())}
              >
                Bỏ chọn hết (xem mọi cơ sở)
              </Button>
            </fieldset>
            <SwitchRow
              label="Chỉ xem đơn do chính mình tạo"
              description="Đơn của người khác không hiện ở danh sách và không mở được."
              checked={onlyOwn}
              onCheckedChange={setOnlyOwn}
            />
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
                disabled={saving}
                className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
              >
                {saving && <LoaderCircle aria-hidden className="animate-spin" />}
                Lưu
              </Button>
            </DialogFooter>
          </form>
        )}
        {error && loading && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
