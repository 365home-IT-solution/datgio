"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { saveCameraSettings, testCameraConnection } from "@/features/camera/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/features/admin/components/form-fields";
import type { CameraSettings } from "@/types/camera";

/**
 * Kết nối tới máy chủ Frigate/go2rtc của đối tác (do đối tác tự dựng). Bỏ trống ô mật khẩu khi sửa thì giữ mật khẩu cũ;
 * nút thử kết nối dùng cấu hình ĐÃ LƯU.
 */
export function CameraSettingsForm({ settings }: { settings: CameraSettings }) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl ?? "");
  const [username, setUsername] = useState(settings.username ?? "");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<"" | "save" | "test">("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    setPending("save");
    setMessage(null);
    const result = await saveCameraSettings({
      baseUrl: baseUrl.trim() || null,
      username: username.trim() || null,
      ...(password && { password }),
    }).catch(() => null);
    setPending("");
    if (!result) return setMessage({ ok: false, text: "Không lưu được. Vui lòng thử lại." });
    if (!result.ok) return setMessage({ ok: false, text: result.message });
    setPassword("");
    setMessage({ ok: true, text: "Đã lưu cấu hình." });
  };

  const test = async () => {
    setPending("test");
    setMessage(null);
    const result = await testCameraConnection().catch(() => null);
    setPending("");
    if (!result) return setMessage({ ok: false, text: "Không thử được. Vui lòng thử lại." });
    setMessage(
      result.ok
        ? { ok: true, text: `Kết nối được, Frigate phiên bản ${result.data.version}.` }
        : { ok: false, text: result.message },
    );
  };

  return (
    <section
      aria-label="Kết nối Frigate"
      className="flex flex-col gap-4 rounded-3xl bg-background p-5 md:p-8"
    >
      <div>
        <h2 className="text-lg font-semibold">Kết nối Frigate</h2>
        <p className="text-sm text-muted-foreground">
          Máy chủ Frigate/go2rtc do đối tác tự dựng. Hệ thống dùng kết nối này để quét người lạ
          ngoài giờ mở cửa.
        </p>
      </div>
      <form
        className="grid gap-4 md:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextField
          label="Địa chỉ máy chủ"
          value={baseUrl}
          onChange={setBaseUrl}
          placeholder="https://frigate.example.com"
          maxLength={255}
        />
        <TextField label="Tài khoản" value={username} onChange={setUsername} maxLength={255} />
        <TextField
          label="Mật khẩu"
          type="password"
          value={password}
          onChange={setPassword}
          maxLength={255}
          autoComplete="new-password"
          hint={settings.hasPassword ? "Đã có mật khẩu. Để trống nếu không đổi." : undefined}
        />
        <div className="flex flex-wrap items-center gap-3 md:col-span-3">
          <Button
            type="submit"
            disabled={pending !== ""}
            className="h-11 rounded-full bg-foreground px-5 text-background hover:bg-foreground/90"
          >
            {pending === "save" && <LoaderCircle aria-hidden className="animate-spin" />}
            Lưu cấu hình
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending !== "" || !settings.baseUrl}
            onClick={() => void test()}
            className="h-11 rounded-full px-5"
          >
            {pending === "test" && <LoaderCircle aria-hidden className="animate-spin" />}
            Thử kết nối
          </Button>
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={message.ok ? "text-sm text-primary" : "text-sm text-destructive"}
            >
              {message.text}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
