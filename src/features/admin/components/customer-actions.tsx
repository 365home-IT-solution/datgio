"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  changeCustomerStatus,
  createCustomer,
  deleteCustomer,
  updateCustomer,
} from "@/app/admin/actions";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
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
import { routes } from "@/constants/routes";

/** Chạy một thao tác, giữ trạng thái đang xử lý và thông báo lỗi tiếng Việt */
function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const run = async (call: () => Promise<{ ok: true } | { ok: false; message: string }>) => {
    setPending(true);
    setError("");
    const result = await call().catch(() => null);
    setPending(false);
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
  return { pending, error, run };
}

const Alert = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : null;

/** Khoá hoặc mở lại tài khoản khách: khách bị khoá không đăng nhập và không đặt sân được */
export function CustomerStatusButton({ id, active }: { id: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAction();

  const confirm = async () => {
    const done = await run(() => changeCustomerStatus(id, active ? "inactive" : "active"));
    if (done) setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5">
          {active ? "Khoá tài khoản" : "Mở lại tài khoản"}
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>{active ? "Khoá tài khoản khách?" : "Mở lại tài khoản khách?"}</DialogTitle>
          <DialogDescription>
            {active
              ? "Khách sẽ không đăng nhập và không đặt sân được cho đến khi bạn mở lại. Các đơn đã đặt vẫn giữ nguyên."
              : "Khách sẽ đăng nhập và đặt sân được trở lại."}
          </DialogDescription>
        </DialogHeader>
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Không đổi
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant={active ? "destructive" : "default"}
            className="rounded-full"
            disabled={pending}
            onClick={confirm}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            {active ? "Khoá" : "Mở lại"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const dateOnly = (value: string | null) => value?.slice(0, 10) ?? "";

/**
 * Form thêm hoặc sửa khách trong một hộp thoại. Thêm: nhập họ tên, số điện thoại, ngày sinh rồi mở hồ sơ khách mới.
 * Sửa: chỉ đổi họ tên và ngày sinh (số điện thoại là tên đăng nhập của khách).
 */
export function CustomerFormDialog({
  customer,
  trigger,
}: {
  customer?: {
    id: string;
    name: string | null;
    phone: string;
    phoneVerified?: boolean;
    dateOfBirth: string | null;
  };
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(dateOnly(customer?.dateOfBirth ?? null));
  const [phoneVerified, setPhoneVerified] = useState(customer?.phoneVerified ?? false);
  const { pending, error, run } = useAction();

  const save = async () => {
    let createdId: string | null = null;
    const done = await run(async () => {
      const result = customer
        ? await updateCustomer(customer.id, { fullName, dateOfBirth, phone, phoneVerified })
        : await createCustomer({ fullName, phone, dateOfBirth });
      if (result.ok && !customer) createdId = result.data.id;
      return result;
    });
    if (!done) return;
    setOpen(false);
    if (createdId) router.push(routes.adminCustomer(createdId));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setFullName(customer?.name ?? "");
          setPhone(customer?.phone ?? "");
          setDateOfBirth(dateOnly(customer?.dateOfBirth ?? null));
          setPhoneVerified(customer?.phoneVerified ?? false);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>{customer ? "Sửa thông tin khách" : "Thêm khách hàng"}</DialogTitle>
          <DialogDescription>
            {customer
              ? "Đổi số điện thoại thì khách đăng nhập bằng số mới. Số mới chưa xác thực, trừ khi bạn đánh dấu đã xác thực."
              : "Khách đến sân trực tiếp. Khách đăng nhập sau bằng mã OTP gửi tới số này; các đơn đã đặt bằng số này được nối vào tài khoản."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FieldGroup>
            <FloatingField
              id="customer-name"
              label="Họ và tên"
              value={fullName}
              onChange={setFullName}
            />
            <FloatingField
              id="customer-phone"
              label="Số điện thoại"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={setPhone}
            />
            {customer && (
              <label className="flex items-center gap-3 text-sm">
                <Checkbox
                  checked={phoneVerified}
                  onCheckedChange={(checked) => setPhoneVerified(checked === true)}
                />
                Số điện thoại đã xác thực
              </label>
            )}
            <FloatingField
              id="customer-dob"
              label="Ngày sinh (không bắt buộc)"
              type="date"
              value={dateOfBirth}
              onChange={setDateOfBirth}
            />
          </FieldGroup>
          <FieldErrors errors={[error]} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" className="rounded-full">
                Huỷ
              </Button>
            </DialogClose>
            <Button type="submit" className="rounded-full" disabled={pending}>
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              {customer ? "Lưu" : "Thêm khách"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Xoá khách (xoá mềm): đơn đã đặt vẫn giữ, số điện thoại dùng lại để đăng ký được */
export function CustomerDeleteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useAction();

  const confirm = async () => {
    const done = await run(() => deleteCustomer(id));
    if (!done) return;
    setOpen(false);
    router.push(routes.adminCustomers);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 rounded-full px-5 text-destructive">
          Xoá khách
        </Button>
      </DialogTrigger>
      <DialogContent className={`${brandFont.className} rounded-3xl`}>
        <DialogHeader>
          <DialogTitle>Xoá khách {name}?</DialogTitle>
          <DialogDescription>
            Khách sẽ không đăng nhập được nữa. Các đơn đã đặt vẫn giữ nguyên và số điện thoại này
            đăng ký lại được. Không hoàn tác được.
          </DialogDescription>
        </DialogHeader>
        <Alert>{error}</Alert>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="rounded-full">
              Không xoá
            </Button>
          </DialogClose>
          <Button
            type="button"
            variant="destructive"
            className="rounded-full"
            disabled={pending}
            onClick={confirm}
          >
            {pending && <LoaderCircle aria-hidden className="animate-spin" />}
            Xoá
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
