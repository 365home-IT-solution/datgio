"use client";

import { LoaderCircle, LogIn } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInWithBackend } from "@/features/auth/use-account";

/**
 * Đăng nhập đối tác bằng tài khoản 365home (bảng `users` của backend): email hoặc số điện thoại +
 * mật khẩu. Backend chỉ nhận tài khoản thuộc một đối tác; đăng ký đối tác mới chưa có API.
 */
export function PartnerLoginStep({ onSuccess }: { onSuccess?: () => void }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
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
      kind: "partner",
      login: login.trim(),
      password,
    });
    setPending(false);
    // Thành công: phiên NextAuth cập nhật
    if (!result.ok) setError(result.failure.message);
    else onSuccess?.();
  };

  const describedBy = error ? "partner-login-error" : undefined;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-6 sm:py-12">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Đăng nhập đối tác</h1>
        <p className="text-muted-foreground">
          Dùng email hoặc số điện thoại và mật khẩu tài khoản đối tác datgio.vn.
        </p>
      </div>

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="partner-login">Email hoặc số điện thoại</Label>
          <Input
            id="partner-login"
            autoComplete="username"
            value={login}
            onChange={(event) => {
              setLogin(event.target.value);
              setError("");
            }}
            placeholder="0912 345 678"
            aria-invalid={error !== "" || undefined}
            aria-describedby={describedBy}
            className="h-12 text-base"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="partner-password">Mật khẩu</Label>
          <Input
            id="partner-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError("");
            }}
            aria-invalid={error !== "" || undefined}
            aria-describedby={describedBy}
            className="h-12 text-base"
          />
        </div>
        {error && (
          <p id="partner-login-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="h-12 text-base">
          {pending ? <LoaderCircle className="animate-spin" /> : <LogIn />}
          Đăng nhập
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Tài khoản được cấp sau khi đăng ký đối tác được duyệt.
        </p>
      </form>
    </div>
  );
}
