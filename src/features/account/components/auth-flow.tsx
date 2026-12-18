"use client";

import { ChevronLeft, KeyRound, LoaderCircle, X } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { Button } from "@/components/ui/button";
import { requestCustomerOtp } from "@/features/account/actions";
import type { AuthStep } from "@/features/account/account-store";
import { signInWithBackend } from "@/features/auth/use-account";
import { useNowSeconds } from "@/hooks/use-now";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

// Gửi mã qua Zalo do backend quyết định: chưa nối Zalo ZNS thì backend báo lỗi; backend chạy
// `OTP_MODE=dev` (chỉ khi phát triển) thì không gửi tin, chấp nhận 6 chữ số bất kỳ.
const DEV_NOTE = process.env.NODE_ENV !== "production";
const PHONE_ERROR = "Số điện thoại chưa đúng. Ví dụ: 0912 345 678";
const NETWORK_ERROR = "Không kết nối được máy chủ datgio.vn. Vui lòng thử lại sau.";
const RESEND_SECONDS = 60;
const PASSWORD_MIN = 8;

/** Gửi mã OTP, gói lỗi mạng (Server Action không gọi được) thành thông báo */
async function sendOtp(phone: string) {
  try {
    return await requestCustomerOtp(phone);
  } catch {
    return { ok: false as const, code: "network", message: NETWORK_ERROR };
  }
}

// Kích thước theo cửa sổ đăng nhập Airbnb: ô nhập 60px bo 12px, nút 48px bo 12px chữ 16px
const PRIMARY = "h-12 w-full rounded-xl text-base font-medium";
const NOTE = "mt-2 text-xs leading-relaxed text-muted-foreground";
const SUBTITLE = "text-center text-muted-foreground";
const TEXT_BUTTON = "h-auto p-0 font-semibold text-foreground underline";
const ICON_BUTTON = "size-8 rounded-full hover:bg-muted [&_svg]:size-4";
const FIELD_BORDER = "border-muted-foreground/60";

type Screen =
  | { step: "phone" }
  | { step: "otp"; phone: string; resendIn: number }
  | { step: "register"; phone: string; registrationToken: string }
  | { step: "password" };

const TITLES: Record<Screen["step"], string> = {
  phone: "Đăng nhập hoặc đăng ký",
  otp: "Xác nhận số điện thoại",
  register: "Hoàn tất đăng ký",
  password: "Đăng nhập bằng mật khẩu",
};

/**
 * Đăng nhập / đăng ký theo luồng của 365home.vn, giao diện như cửa sổ đăng nhập của Airbnb
 * (nút quay lại / đóng ở hai góc trên, logo và tiêu đề lớn ở giữa, rồi đến form):
 * số điện thoại → mã OTP qua Zalo → (số mới) hoàn tất đăng ký; hoặc số điện thoại + mật khẩu.
 * Dùng trong cửa sổ (`AuthDialog`, `titleAs={DialogTitle}`) và trang `/dang-nhap/`.
 */
export function AuthFlow({
  initialStep = "phone",
  titleAs: Title = "h1",
  onClose,
  onDone,
}: {
  initialStep?: AuthStep;
  /** Thẻ tiêu đề: `DialogTitle` khi nằm trong cửa sổ, mặc định `h1` */
  titleAs?: React.ElementType;
  /** Có thì hiện nút X ở màn hình đầu */
  onClose?: () => void;
  /** Gọi sau khi đăng nhập / đăng ký xong (phiên NextAuth đã cập nhật) */
  onDone?: () => void;
}) {
  const [screen, setScreen] = useState<Screen>({ step: initialStep });
  // Số vừa nhập, giữ lại khi chuyển qua lại giữa đăng nhập bằng mã và bằng mật khẩu
  const [lastPhone, setLastPhone] = useState("");
  const finish = () => onDone?.();

  const back = screen.step === "phone" ? null : () => setScreen({ step: "phone" });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Hàng nút: quay lại bên trái, đóng bên phải (biểu tượng cách mép 24px như Airbnb) */}
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        {back ? (
          <Button type="button" variant="ghost" size="icon" onClick={back} className={ICON_BUTTON}>
            <ChevronLeft aria-hidden />
            <span className="sr-only">Quay lại</span>
          </Button>
        ) : (
          <span />
        )}
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className={ICON_BUTTON}
          >
            <X aria-hidden />
            <span className="sr-only">Đóng</span>
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-12">
        <Image src="/logo.webp" alt="" width={784} height={90} className="mx-auto h-5 w-auto" />
        <Title className="mt-4 text-center text-[26px] leading-[30px] font-semibold">
          {TITLES[screen.step]}
        </Title>
        <div className="mt-8" />
        {screen.step === "phone" && (
          <PhoneStep
            initialPhone={lastPhone}
            onSent={(phone, resendIn) => {
              setLastPhone(phone);
              setScreen({ step: "otp", phone, resendIn });
            }}
            onUsePassword={() => setScreen({ step: "password" })}
          />
        )}
        {screen.step === "otp" && (
          <OtpStep
            phone={screen.phone}
            resendIn={screen.resendIn}
            onSignedIn={finish}
            onNewPhone={(registrationToken) =>
              setScreen({ step: "register", phone: screen.phone, registrationToken })
            }
          />
        )}
        {screen.step === "register" && (
          <RegisterStep
            phone={screen.phone}
            registrationToken={screen.registrationToken}
            onRegistered={finish}
          />
        )}
        {screen.step === "password" && (
          <PasswordStep
            initialPhone={lastPhone}
            onSignedIn={finish}
            onUseOtp={(phone) => {
              if (phone) setLastPhone(phone);
              setScreen({ step: "phone" });
            }}
          />
        )}
      </div>
    </div>
  );
}

function PhoneStep({
  initialPhone,
  onSent,
  onUsePassword,
}: {
  initialPhone: string;
  /** Đã gửi mã; `resendIn` = số giây phải chờ trước khi gửi lại */
  onSent: (phone: string, resendIn: number) => void;
  onUsePassword: () => void;
}) {
  const id = useId();
  const [value, setValue] = useState(initialPhone ? formatPhone(initialPhone) : "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const phone = normalizePhone(value);
    if (!phone) return setError(PHONE_ERROR);
    setPending(true);
    const result = await sendOtp(phone);
    setPending(false);
    if (result.ok) onSent(phone, result.resendIn);
    else setError(result.message);
  };

  return (
    <>
      <form onSubmit={submit} noValidate>
        <FieldGroup className={FIELD_BORDER}>
          <FloatingField
            id={`${id}-phone`}
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={value}
            onChange={(next) => {
              setValue(next);
              setError("");
            }}
            error={error || undefined}
            className="h-[60px]"
          />
        </FieldGroup>
        <FieldErrors errors={[error]} />
        <p className={NOTE}>Mã xác minh gửi qua Zalo, hãy dùng số đã có tài khoản Zalo.</p>
        <SubmitButton pending={pending}>Tiếp tục</SubmitButton>
      </form>

      {/* "hoặc" nằm đè lên đường kẻ như Airbnb */}
      <div className="relative my-6 text-center text-sm">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <span className="relative bg-background px-3">hoặc</span>
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={onUsePassword}
        className={cn(PRIMARY, "relative text-sm [&_svg]:size-5")}
      >
        <KeyRound aria-hidden className="absolute left-5" />
        Đăng nhập bằng mật khẩu
      </Button>
    </>
  );
}

function OtpStep({
  phone,
  resendIn,
  onSignedIn,
  onNewPhone,
}: {
  phone: string;
  /** Số giây phải chờ trước khi gửi lại mã (backend trả về khi gửi) */
  resendIn: number;
  /** Số đã có tài khoản: đã đăng nhập */
  onSignedIn: () => void;
  /** Số mới: chuyển sang hoàn tất đăng ký với mã đăng ký tạm */
  onNewPhone: (registrationToken: string) => void;
}) {
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // Mốc gửi mã: null = vừa gửi khi mở bước này (đếm từ lần đầu đọc được giờ)
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [resendSeconds, setResendSeconds] = useState(resendIn || RESEND_SECONDS);
  const now = useNowSeconds();
  const start = sentAt ?? now;
  const waitSeconds =
    start === null || now === null
      ? resendSeconds
      : Math.max(0, resendSeconds - Math.round((now - start) / 1000));
  if (sentAt === null && now !== null) setSentAt(now);

  const verify = async (value: string) => {
    if (pending) return;
    if (!/^\d{6}$/.test(value)) return setError("Mã xác minh gồm 6 chữ số.");
    setPending(true);
    const result = await signInWithBackend({ flow: "otp", phone, code: value });
    setPending(false);
    if (result.ok) return onSignedIn();
    if (result.failure.code === "registration_required" && result.failure.registrationToken) {
      return onNewPhone(result.failure.registrationToken);
    }
    setError(result.failure.message);
  };

  const resend = async () => {
    setCode("");
    setError("");
    const result = await sendOtp(phone);
    if (!result.ok) return setError(result.message);
    setResendSeconds(result.resendIn);
    setSentAt(now);
  };

  return (
    <>
      <p className={SUBTITLE}>
        Nhập mã 6 số đã gửi qua Zalo tới{" "}
        <span className="font-semibold whitespace-nowrap text-foreground">
          {formatPhone(phone)}
        </span>
        .
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void verify(code);
        }}
        noValidate
        className="mt-6"
      >
        <label htmlFor={`${id}-code`} className="sr-only">
          Mã xác minh 6 số
        </label>
        <input
          id={`${id}-code`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          readOnly={pending}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(digits);
            setError("");
            // Đủ 6 số thì xác minh luôn, như Airbnb
            if (digits.length === 6) void verify(digits);
          }}
          placeholder="––––––"
          aria-invalid={error ? true : undefined}
          className="h-[60px] w-full rounded-xl border border-muted-foreground/60 bg-transparent text-center font-mono text-2xl font-semibold tracking-[0.5em] outline-none placeholder:text-muted-foreground/50 focus-visible:ring-2 focus-visible:ring-foreground aria-invalid:bg-destructive/5 aria-invalid:ring-1 aria-invalid:ring-destructive"
        />
        <FieldErrors errors={[error]} />
        {DEV_NOTE && (
          <p className={NOTE}>
            Môi trường phát triển: backend chạy <code>OTP_MODE=dev</code> không gửi tin Zalo thật,
            nhập 6 chữ số bất kỳ.
          </p>
        )}

        <SubmitButton pending={pending}>Tiếp tục</SubmitButton>
        <div className="mt-6 text-center text-sm">
          {waitSeconds > 0 ? (
            <p className="text-muted-foreground" aria-live="polite">
              Gửi lại mã sau {waitSeconds} giây
            </p>
          ) : (
            <Button
              type="button"
              variant="link"
              onClick={() => void resend()}
              className={TEXT_BUTTON}
            >
              Gửi lại mã
            </Button>
          )}
        </div>
      </form>
    </>
  );
}

type RegisterErrors = { name?: string; birthDate?: string; password?: string; confirm?: string };

/**
 * Ngày sinh gõ tay dạng ngày/tháng/năm (ô date của trình duyệt theo ngôn ngữ máy, có thể thành
 * tháng/ngày/năm): chỉ giữ chữ số, tự chèn "/".
 */
function maskDate(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

/** "25/08/1995" → "1995-08-25"; sai dạng hoặc ngày không có thật (31/02) thì null */
function parseBirthDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCDate() !== Number(day) || date.getUTCMonth() !== Number(month) - 1) return null;
  return `${year}-${month}-${day}`;
}

function RegisterStep({
  phone,
  registrationToken,
  onRegistered,
}: {
  phone: string;
  /** Mã đăng ký tạm (15 phút) backend cấp sau khi xác minh OTP số mới */
  registrationToken: string;
  onRegistered: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // Link giới thiệu của bạn bè có dạng ?ref=MA; form này chỉ hiện sau khi khách bấm nên không lệch với bản render ở server
  const [referralCode, setReferralCode] = useState(() =>
    (new URLSearchParams(window.location.search).get("ref") ?? "").toUpperCase().slice(0, 20),
  );
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const today = new Date().toISOString().slice(0, 10);
    const birthIso = parseBirthDate(birthDate);
    const next: RegisterErrors = {
      name: name.trim().length >= 2 ? undefined : "Vui lòng nhập họ và tên.",
      birthDate: !birthDate
        ? "Vui lòng nhập ngày sinh."
        : !birthIso || birthIso < "1900-01-01" || birthIso >= today
          ? "Ngày sinh chưa đúng. Ví dụ: 25/08/1995"
          : undefined,
    };
    if (password || confirm) {
      if (password.length < PASSWORD_MIN) {
        next.password = `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`;
      } else if (password !== confirm) {
        next.confirm = "Mật khẩu nhập lại chưa khớp.";
      }
    }
    setErrors(next);
    if (Object.values(next).some(Boolean) || !birthIso) return;
    setPending(true);
    const result = await signInWithBackend({
      flow: "register",
      registrationToken,
      fullName: name.trim(),
      dateOfBirth: birthIso,
      password: password || undefined,
      referralCode: referralCode.trim() || undefined,
    });
    setPending(false);
    if (result.ok) onRegistered();
    else setFormError(result.failure.message);
  };

  const clear = (key: keyof RegisterErrors) => setErrors((current) => ({ ...current, [key]: "" }));

  return (
    <>
      <p className={SUBTITLE}>
        Số{" "}
        <span className="font-semibold whitespace-nowrap text-foreground">
          {formatPhone(phone)}
        </span>{" "}
        chưa có tài khoản. Điền thêm vài thông tin để tạo tài khoản.
      </p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-6">
        <section>
          <h3 className="mb-2 font-semibold">Thông tin cá nhân</h3>
          <FieldGroup className={FIELD_BORDER}>
            <FloatingField
              id={`${id}-name`}
              label="Họ và tên"
              autoComplete="name"
              value={name}
              onChange={(value) => {
                setName(value);
                clear("name");
              }}
              error={errors.name}
            />
            <FloatingField
              id={`${id}-birth`}
              label="Ngày sinh (ngày/tháng/năm)"
              inputMode="numeric"
              autoComplete="bday"
              value={birthDate}
              onChange={(value) => {
                setBirthDate(maskDate(value));
                clear("birthDate");
              }}
              error={errors.birthDate}
            />
          </FieldGroup>
          <FieldErrors errors={[errors.name, errors.birthDate]} />
          <p className={NOTE}>Ghi đúng họ tên để sân đối chiếu thuận lợi khi bạn đến chơi.</p>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">
            Mã giới thiệu{" "}
            <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
          </h3>
          <FieldGroup className={FIELD_BORDER}>
            <FloatingField
              id={`${id}-referral`}
              label="Mã giới thiệu của bạn bè"
              autoCapitalize="characters"
              value={referralCode}
              onChange={(value) => setReferralCode(value.toUpperCase().slice(0, 20))}
            />
          </FieldGroup>
          <p className={NOTE}>
            Nhập mã của bạn bè để nhận ưu đãi chào mừng khi chương trình đang bật.
          </p>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between gap-4">
            <h3 className="font-semibold">
              Mật khẩu <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
            </h3>
            <PasswordToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
          </div>
          <FieldGroup className={FIELD_BORDER}>
            <FloatingField
              id={`${id}-password`}
              label="Mật khẩu"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                clear("password");
              }}
              error={errors.password}
            />
            <FloatingField
              id={`${id}-confirm`}
              label="Nhập lại mật khẩu"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(value) => {
                setConfirm(value);
                clear("confirm");
              }}
              error={errors.confirm}
            />
          </FieldGroup>
          <FieldErrors errors={[errors.password, errors.confirm]} />
          <p className={NOTE}>
            Đặt mật khẩu (ít nhất {PASSWORD_MIN} ký tự) để lần sau đăng nhập bằng số điện thoại và
            mật khẩu, không cần chờ mã.
          </p>
        </section>

        <div className="border-t pt-6">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Bằng việc chọn <strong className="text-foreground">Đồng ý và tiếp tục</strong>, tôi đồng
            ý với Điều khoản sử dụng và Chính sách bảo mật của datgio.vn.
          </p>
          <FieldErrors errors={[formError]} />
          <SubmitButton pending={pending}>Đồng ý và tiếp tục</SubmitButton>
        </div>
      </form>
    </>
  );
}

function PasswordStep({
  initialPhone,
  onSignedIn,
  onUseOtp,
}: {
  initialPhone: string;
  onSignedIn: () => void;
  /** Quay về đăng nhập bằng mã, mang theo số đã nhập (nếu hợp lệ) */
  onUseOtp: (phone: string | null) => void;
}) {
  const id = useId();
  const [phone, setPhone] = useState(initialPhone ? formatPhone(initialPhone) : "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ phone?: string; password?: string; form?: string }>({});
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const normalized = normalizePhone(phone);
    const next = {
      phone: normalized ? undefined : PHONE_ERROR,
      password: password ? undefined : "Vui lòng nhập mật khẩu.",
    };
    if (!normalized || next.password) return setErrors(next);
    setPending(true);
    const result = await signInWithBackend({ flow: "password", phone: normalized, password });
    setPending(false);
    if (result.ok) onSignedIn();
    else setErrors({ form: result.failure.message });
  };

  return (
    <>
      <form onSubmit={submit} noValidate>
        <div className="mb-2 flex justify-end">
          <PasswordToggle shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
        </div>
        <FieldGroup className={FIELD_BORDER}>
          <FloatingField
            id={`${id}-phone`}
            label="Số điện thoại"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(value) => {
              setPhone(value);
              setErrors({});
            }}
            error={errors.phone}
          />
          <FloatingField
            id={`${id}-password`}
            label="Mật khẩu"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              setErrors({});
            }}
            error={errors.password}
          />
        </FieldGroup>
        <FieldErrors errors={[errors.phone, errors.password, errors.form]} />
        <SubmitButton pending={pending}>Đăng nhập</SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Quên mật khẩu?{" "}
        <Button
          type="button"
          variant="link"
          onClick={() => onUseOtp(normalizePhone(phone))}
          className={TEXT_BUTTON}
        >
          Đăng nhập bằng mã Zalo
        </Button>
      </p>
    </>
  );
}

/** Nút gửi chính của từng bước; đang gọi máy chủ thì hiện vòng xoay và không bấm lại được */
function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" disabled={pending} aria-busy={pending} className={cn(PRIMARY, "mt-4")}>
      {pending && <LoaderCircle aria-hidden className="animate-spin" />}
      {children}
    </Button>
  );
}

function PasswordToggle({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <Button
      type="button"
      variant="link"
      aria-pressed={shown}
      onClick={onToggle}
      className={cn(TEXT_BUTTON, "text-sm")}
    >
      {shown ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
    </Button>
  );
}
