"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { saveBranch } from "@/app/admin/actions";
import { routes } from "@/constants/routes";
import { fromNumber, toDecimal, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import type { Branch, BranchInput } from "@/types/admin";
import { FormSection, SwitchRow, TextAreaField, TextField } from "./form-fields";
import { LocationFields } from "./location-fields";
import type { SearchOption } from "./search-select";

const initialValues = (branch: Branch | null) => ({
  name: branch?.name ?? "",
  lodgingType: branch?.lodgingType ?? "",
  managerName: branch?.managerName ?? "",
  description: branch?.description ?? "",
  checkinTime: branch?.checkinTime ?? "14:00",
  checkoutTime: branch?.checkoutTime ?? "12:00",
  address: branch?.address ?? "",
  latitude: fromNumber(branch?.latitude),
  longitude: fromNumber(branch?.longitude),
  policy: branch?.policy ?? "",
  isActive: branch?.isActive ?? true,
});

type Values = ReturnType<typeof initialValues>;

/** Form thêm / sửa chi nhánh, lưu qua Server Action `saveBranch` */
export function BranchForm({ branch }: { branch: Branch | null }) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => initialValues(branch));
  // Tỉnh/Thành phố và Phường/Xã (đơn vị hành chính hiện hành); lưu cả mã và tên
  const [location, setLocation] = useState<{
    province: SearchOption | null;
    ward: SearchOption | null;
  }>(() => ({
    province: branch?.provinceCode
      ? { code: branch.provinceCode, name: branch.provinceName ?? "" }
      : null,
    ward: branch?.wardCode ? { code: branch.wardCode, name: branch.wardName ?? "" } : null,
  }));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setSaved(false);
    };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const latitude = toDecimal(values.latitude);
    const longitude = toDecimal(values.longitude);
    if (values.name.trim().length < 2) return setError("Vui lòng nhập tên chi nhánh.");
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return setError("Toạ độ chưa đúng, ví dụ vĩ độ 10.0341, kinh độ 105.7882.");
    }
    const input: BranchInput = {
      name: values.name.trim(),
      lodgingType: toText(values.lodgingType),
      managerName: toText(values.managerName),
      description: toText(values.description),
      checkinTime: values.checkinTime || null,
      checkoutTime: values.checkoutTime || null,
      provinceCode: location.province?.code ?? null,
      provinceName: location.province?.name ?? null,
      wardCode: location.ward?.code ?? null,
      wardName: location.ward?.name ?? null,
      address: toText(values.address),
      latitude,
      longitude,
      policy: toText(values.policy),
      isActive: values.isActive,
    };
    setPending(true);
    setError("");
    const result = await saveBranch(branch?.id ?? null, input).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSaved(true);
    if (!branch) router.replace(routes.adminBranch(result.data.id));
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col pb-28">
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection title="Thông tin chi nhánh">
          <TextField
            label="Tên chi nhánh"
            value={values.name}
            onChange={set("name")}
            maxLength={255}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Loại hình lưu trú"
              value={values.lodgingType}
              onChange={set("lodgingType")}
              placeholder="Homestay, khách sạn…"
            />
            <TextField
              label="Người quản lý vận hành"
              value={values.managerName}
              onChange={set("managerName")}
            />
          </div>
          <TextAreaField label="Mô tả" value={values.description} onChange={set("description")} />
        </FormSection>

        <FormSection
          title="Giờ nhận và trả phòng"
          description="Mặc định cho các phòng của chi nhánh."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Giờ nhận phòng"
              type="time"
              value={values.checkinTime}
              onChange={set("checkinTime")}
            />
            <TextField
              label="Giờ trả phòng"
              type="time"
              value={values.checkoutTime}
              onChange={set("checkoutTime")}
            />
          </div>
        </FormSection>

        <FormSection
          title="Địa chỉ và vị trí"
          description="Tỉnh/Thành phố và Phường/Xã theo đơn vị hành chính hiện hành (sau sáp nhập 2025). Toạ độ dùng để hiện chi nhánh trên bản đồ."
        >
          <LocationFields
            province={location.province}
            ward={location.ward}
            onChange={(next) => {
              setLocation(next);
              setSaved(false);
            }}
          />
          <TextField
            label="Số nhà, tên đường"
            value={values.address}
            onChange={set("address")}
            maxLength={255}
            placeholder="12 Nguyễn Trãi"
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Vĩ độ"
              value={values.latitude}
              onChange={set("latitude")}
              inputMode="decimal"
              placeholder="10.0341"
            />
            <TextField
              label="Kinh độ"
              value={values.longitude}
              onChange={set("longitude")}
              inputMode="decimal"
              placeholder="105.7882"
            />
          </div>
        </FormSection>

        <FormSection title="Chính sách và hiển thị">
          <TextAreaField
            label="Chính sách mặc định"
            value={values.policy}
            onChange={set("policy")}
            rows={5}
            hint="Quy định nhận phòng, huỷ phòng… áp dụng cho chi nhánh."
          />
          <SwitchRow
            label="Đang hoạt động"
            description="Tắt khi chi nhánh tạm ngừng nhận khách."
            checked={values.isActive}
            onCheckedChange={set("isActive")}
          />
        </FormSection>
      </div>

      <div className="fixed inset-x-0 bottom-16 z-30 border-t bg-background/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
          <p
            role={error ? "alert" : "status"}
            className={cn("min-w-0 text-sm", error ? "text-destructive" : "text-muted-foreground")}
          >
            {error || (saved ? "Đã lưu thay đổi." : "")}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button asChild variant="ghost" className="h-12 rounded-xl px-5 text-base underline">
              <Link prefetch={false} href={routes.adminBranches}>
                {branch ? "Quay lại" : "Huỷ"}
              </Link>
            </Button>
            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="h-12 rounded-xl px-6 text-base"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              {branch ? "Lưu" : "Tạo chi nhánh"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
