"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { brandFont } from "@/config/fonts";
import { cn } from "@/lib/utils";

/** Ô nhập kiểu website: cao 48px, bo 12px, chữ 16px */
export const CONTROL = "h-12 rounded-xl px-4 text-base md:text-base";

/**
 * Một mục của form sửa (như trình soạn chỗ ở của Airbnb): tiêu đề, mô tả xám, nội dung;
 * các mục ngăn bằng đường kẻ.
 */
export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("flex flex-col gap-5 border-b py-8 first:pt-0 last:border-b-0", className)}
    >
      <div>
        <h2 className="text-[22px] leading-tight font-semibold">{title}</h2>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

type FieldProps = {
  label: string;
  hint?: string;
  className?: string;
};

export function FieldShell({
  id,
  label,
  hint,
  className,
  children,
}: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
      </Label>
      {children}
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TextField({
  label,
  hint,
  className,
  value,
  onChange,
  suffix,
  ...props
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  /** Chữ nhỏ cuối ô (đơn vị: đ, m², %) */
  suffix?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange" | "className">) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} className={className}>
      <div className="relative">
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(CONTROL, suffix && "pr-14")}
          {...props}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </FieldShell>
  );
}

export function TextAreaField({
  label,
  hint,
  className,
  value,
  onChange,
  rows = 4,
  ...props
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<"textarea">, "value" | "onChange" | "className">) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} className={className}>
      <Textarea
        id={id}
        value={value}
        rows={rows}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-24 rounded-xl px-4 py-3 text-base md:text-base"
        {...props}
      />
    </FieldShell>
  );
}

type Option = { value: string; label: string };

/** Dòng trong danh sách xổ xuống: cao 44px, chữ 16px; đang chọn thì đậm, dấu tích bên phải */
const MENU_ITEM =
  "h-11 rounded-xl pr-10 pl-3 text-base focus:bg-muted data-[state=checked]:font-semibold [&>span:first-child]:right-3";

/**
 * Chọn một giá trị trong danh sách dài (vd chi nhánh). `""` = chưa chọn: ô hiện chữ mờ `placeholder`,
 * danh sách chỉ có lựa chọn thật (không đưa "chưa chọn" vào như một lựa chọn); `clearLabel` thêm dòng
 * bỏ chọn ở cuối khi đã chọn. Danh sách ngắn (≤ 6) dùng `ChoiceField` (nút bấm) thay vì xổ xuống.
 */
export function SelectField({
  label,
  hint,
  className,
  value,
  onChange,
  options,
  placeholder = "Chọn…",
  clearLabel,
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  clearLabel?: string;
}) {
  const id = useId();
  const CLEAR = "__clear__";
  return (
    <FieldShell id={id} label={label} hint={hint} className={className}>
      <Select
        // key: Radix không về lại placeholder khi value thành "", dựng lại ô để hiện placeholder
        key={value ? "set" : "empty"}
        value={value || undefined}
        onValueChange={(next) => onChange(next === CLEAR ? "" : next)}
      >
        <SelectTrigger
          id={id}
          className={cn(
            CONTROL,
            "w-full border-input data-[placeholder]:text-muted-foreground data-[size=default]:h-12 [&_svg]:size-5",
          )}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        {/* Render qua portal, nằm ngoài layout admin nên phải tự gắn font */}
        <SelectContent
          position="popper"
          sideOffset={8}
          className={cn(
            brandFont.className,
            "max-h-80 min-w-(--radix-select-trigger-width) rounded-2xl border-0 p-1.5 shadow-[0_8px_28px_rgb(0_0_0/0.14)] ring-1 ring-black/5",
          )}
        >
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className={MENU_ITEM}>
              {option.label}
            </SelectItem>
          ))}
          {clearLabel && value && (
            <SelectItem
              value={CLEAR}
              className={cn(MENU_ITEM, "mt-1 border-t text-muted-foreground")}
            >
              {clearLabel}
            </SelectItem>
          )}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

/**
 * Chọn một trong vài lựa chọn bằng nút viên thuốc (như bộ lọc của Airbnb), dùng thay ô xổ xuống khi
 * danh sách ngắn: thấy hết lựa chọn, bấm một lần. Bấm lại nút đang chọn thì bỏ chọn (`""`).
 */
export function ChoiceField({
  label,
  hint,
  className,
  value,
  onChange,
  options,
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cn("flex flex-col gap-2", className)}>
      <span id={id} className="text-sm font-medium">
        {label}
      </span>
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={onChange}
        className="flex-wrap justify-start gap-2"
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className="h-11 rounded-full border px-5 text-base data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:font-semibold"
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Dòng bật / tắt: tên, mô tả bên trái, công tắc bên phải */
export function SwitchRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6">
      <Label htmlFor={id} className="flex flex-col items-start gap-1">
        <span className="text-base font-medium">{label}</span>
        {description && (
          <span className="text-sm font-normal text-muted-foreground">{description}</span>
        )}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
