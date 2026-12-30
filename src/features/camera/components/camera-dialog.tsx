"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { brandFont } from "@/config/fonts";
import {
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "@/features/admin/components/form-fields";
import { deleteCamera, saveCamera } from "@/features/camera/actions";
import type { Camera } from "@/types/camera";

type CourtOption = { id: number; name: string };

/**
 * Hộp thoại thêm hoặc sửa camera của sân. Địa chỉ RTSP chỉ cần khi camera chưa có sẵn trong Frigate và không bao giờ
 * hiện lại sau khi lưu: để trống ô này khi sửa thì giữ nguyên.
 */
export function CameraDialog({ camera, courts }: { camera: Camera | null; courts: CourtOption[] }) {
  const [open, setOpen] = useState(false);
  const [courtId, setCourtId] = useState(camera ? String(camera.courtId) : "");
  const [name, setName] = useState(camera?.name ?? "");
  const [streamKey, setStreamKey] = useState(camera?.streamKey ?? "");
  const [frigateName, setFrigateName] = useState(camera?.frigateCameraName ?? "");
  const [rtsp, setRtsp] = useState("");
  const [note, setNote] = useState(camera?.note ?? "");
  const [isActive, setIsActive] = useState(camera?.isActive ?? true);
  const [alertEnabled, setAlertEnabled] = useState(camera?.alertEnabled ?? false);
  const [alertStart, setAlertStart] = useState(camera?.alertStart ?? "22:00");
  const [alertEnd, setAlertEnd] = useState(camera?.alertEnd ?? "05:00");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!courtId) return setError("Chọn sân.");
    if (!name.trim()) return setError("Nhập tên camera.");
    if (!streamKey.trim()) return setError("Nhập tên nguồn (go2rtc).");
    setSaving(true);
    setError("");
    const result = await saveCamera(camera?.id ?? null, {
      courtId: Number(courtId),
      name: name.trim(),
      streamKey: streamKey.trim(),
      frigateCameraName: frigateName.trim() || null,
      ...(rtsp.trim() && { rtspUrl: rtsp.trim() }),
      note: note.trim() || null,
      isActive,
      alertEnabled,
      alertStart: alertEnabled ? alertStart : null,
      alertEnd: alertEnabled ? alertEnd : null,
    }).catch(() => null);
    setSaving(false);
    if (!result) return setError("Không lưu được camera. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    const warning = (result.data as { streamWarning?: string | null } | null)?.streamWarning;
    if (warning) return setError(`Đã lưu camera nhưng chưa đăng ký được luồng: ${warning}`);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setCourtId(camera ? String(camera.courtId) : "");
          setName(camera?.name ?? "");
          setStreamKey(camera?.streamKey ?? "");
          setFrigateName(camera?.frigateCameraName ?? "");
          setRtsp("");
          setNote(camera?.note ?? "");
          setIsActive(camera?.isActive ?? true);
          setAlertEnabled(camera?.alertEnabled ?? false);
          setAlertStart(camera?.alertStart ?? "22:00");
          setAlertEnd(camera?.alertEnd ?? "05:00");
        }
        setOpen(next);
        setError("");
      }}
    >
      <DialogTrigger asChild>
        {camera ? (
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-full px-3 text-sm"
            aria-label={`Sửa camera ${camera.name}`}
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
            Thêm camera
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className={brandFont.className}>
        <DialogHeader>
          <DialogTitle>{camera ? "Sửa camera" : "Thêm camera"}</DialogTitle>
          <DialogDescription>
            Camera an ninh giám sát theo sân. Tên nguồn phải khớp với camera đã khai báo trên máy
            chủ go2rtc/Frigate.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto px-1"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SelectField
            label="Sân"
            value={courtId}
            placeholder="Chọn sân"
            onChange={setCourtId}
            options={courts.map((court) => ({ value: String(court.id), label: court.name }))}
          />
          <TextField label="Tên camera" value={name} onChange={setName} maxLength={255} />
          <TextField
            label="Tên nguồn (go2rtc)"
            value={streamKey}
            onChange={setStreamKey}
            maxLength={255}
          />
          <TextField
            label="Tên camera trong Frigate"
            value={frigateName}
            onChange={setFrigateName}
            maxLength={255}
            hint="Để trống nếu trùng tên nguồn."
          />
          <TextField
            label="Địa chỉ RTSP"
            type="password"
            value={rtsp}
            onChange={setRtsp}
            maxLength={1000}
            autoComplete="off"
            hint={
              camera?.hasRtsp
                ? "Đã khai báo. Để trống nếu không đổi."
                : "Chỉ điền khi camera chưa có sẵn trong Frigate."
            }
          />
          <TextAreaField label="Ghi chú" value={note} onChange={setNote} rows={2} maxLength={500} />
          <SwitchRow
            label="Đang hoạt động"
            description="Tắt để tạm ngừng dùng camera này."
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          <SwitchRow
            label="Cảnh báo người ngoài giờ"
            description="Quét định kỳ, thấy người trong khung giờ dưới đây thì ghi cảnh báo."
            checked={alertEnabled}
            onCheckedChange={setAlertEnabled}
          />
          {alertEnabled && (
            <div className="grid grid-cols-2 gap-4">
              <TextField label="Bắt đầu" type="time" value={alertStart} onChange={setAlertStart} />
              <TextField label="Kết thúc" type="time" value={alertEnd} onChange={setAlertEnd} />
            </div>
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
              disabled={saving}
              className="h-11 rounded-full bg-foreground text-background hover:bg-foreground/90"
            >
              {saving && <LoaderCircle aria-hidden className="animate-spin" />}
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Xoá camera ngay trên dòng danh sách (kèm các cảnh báo của camera) */
export function CameraDelete({ camera }: { camera: Camera }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    if (!window.confirm(`Xoá camera ${camera.name} cùng các cảnh báo của nó?`)) return;
    setPending(true);
    setError("");
    const result = await deleteCamera(camera.id).catch(() => null);
    setPending(false);
    if (!result) setError("Không xoá được. Vui lòng thử lại.");
    else if (!result.ok) setError(result.message);
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => void remove()}
        className="h-9 rounded-full px-3 text-sm text-destructive"
        aria-label={`Xoá camera ${camera.name}`}
      >
        {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
        Xoá
      </Button>
      {error && (
        <span role="alert" className="max-w-64 text-right text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
