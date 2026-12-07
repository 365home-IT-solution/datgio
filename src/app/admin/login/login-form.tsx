"use client";

import { useId, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { Button } from "@/components/ui/button";
import { routes } from "@/constants/routes";
import { signInWithBackend } from "@/features/auth/use-account";

/** Chỉ cho phép quay lại đường dẫn nội bộ trong /admin (chống open redirect). */
function safeAdminPath(value: string | null): string {
  const path = value ?? "";
  return path.startsWith("/admin/") && !path.startsWith("//") && !path.includes("\\")
    ? path
    : routes.admin;
}

/**
 * Form đăng nhập admin: tài khoản `users` của backend (email hoặc số điện thoại + mật khẩu), chỉ nhận
 * tài khoản có role admin. Ô nhập nhãn nổi và nút như cửa sổ đăng nhập của website.
 */
export function LoginForm() {
  const id = useId();
  const router = useRouter();
  const from = useSearchParams().get("from");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    if (!login.trim() || !password) {
      setError("Vui lòng nhập email hoặc số điện thoại và mật khẩu.");
      return;
    }
    setPending(true);
    setError("");
    const result = await signInWithBackend({
      flow: "staff",
      kind: "admin",
      login: login.trim(),
      password,
    });
    if (!result.ok) {
      setPending(false);
      setError(result.failure.message);
      return;
    }
    router.replace(safeAdminPath(from));
    router.refresh();
  };

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="text-center text-[26px] leading-[30px] font-semibold">Đăng nhập quản trị</h1>
      <p className="mt-2 text-center text-muted-foreground">
        Dùng tài khoản quản trị datgio.vn (email hoặc số điện thoại).
      </p>

      <div className="mt-8 mb-2 flex justify-end">
        <Button
          type="button"
          variant="link"
          aria-pressed={showPassword}
          onClick={() => setShowPassword(!showPassword)}
          className="h-auto p-0 text-sm font-semibold text-foreground underline"
        >
          {showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        </Button>
      </div>
      <FieldGroup className="border-muted-foreground/60">
        <FloatingField
          id={`${id}-login`}
          label="Email hoặc số điện thoại"
          autoComplete="username"
          value={login}
          onChange={(value) => {
            setLogin(value);
            setError("");
          }}
          error={error || undefined}
        />
        <FloatingField
          id={`${id}-password`}
          label="Mật khẩu"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setError("");
          }}
          error={error || undefined}
        />
      </FieldGroup>
      <FieldErrors errors={[error]} />
      <Button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="mt-4 h-12 w-full rounded-xl text-base font-medium"
      >
        {pending && <LoaderCircle aria-hidden className="animate-spin" />}
        Đăng nhập
      </Button>
    </form>
  );
}
