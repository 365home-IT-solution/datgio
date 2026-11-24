"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { deleteCourt, saveCourt } from "@/app/admin/actions";
import { brandFont } from "@/config/fonts";
import { routes } from "@/constants/routes";
import { formatMoney, fromNumber, toAmount, toDecimal, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import {
  COURT_SURFACES,
  type Branch,
  type Court,
  type CourtAmenity,
  type CourtInput,
  type CourtService,
  type CourtSurface,
  type SportCategory,
} from "@/types/admin";
import {
  ChoiceField,
  FormSection,
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "./form-fields";
import { photoFromMedia, RoomPhotos, type RoomPhoto } from "./room-photos";

const PILL =
  "h-10 rounded-full border px-4 text-sm font-medium data-[state=on]:border-foreground data-[state=on]:bg-muted";

/** Giá trị form (chuỗi như trong ô nhập) dựng từ sân đang sửa, hoặc mặc định khi thêm mới */
function initialValues(court: Court | null) {
  return {
    name: court?.name ?? "",
    sportCategoryId: court ? String(court.category.id) : "",
    branchId: court?.branch ? String(court.branch.id) : "",
    shortDescription: court?.shortDescription ?? "",
    description: court?.description ?? "",
    lengthM: fromNumber(court?.lengthM),
    widthM: fromNumber(court?.widthM),
    surface: court?.surface ?? "",
    capacity: fromNumber(court?.capacity),
    setting: court?.isIndoor ? "indoor" : "outdoor",
    pricePerHour: fromNumber(court?.pricePerHour),
    peakPricePerHour: fromNumber(court?.peakPricePerHour),
    weekendPricePerHour: fromNumber(court?.weekendPricePerHour),
    openTime: court?.openTime ?? "06:00",
    closeTime: court?.closeTime ?? "22:00",
    address: court?.address ?? "",
    latitude: fromNumber(court?.latitude),
    longitude: fromNumber(court?.longitude),
    mapUrl: court?.mapUrl ?? "",
    sortOrder: String(court?.sortOrder ?? 0),
    isActive: court?.isActive ?? true,
    isFeatured: court?.isFeatured ?? false,
  };
}

type Values = ReturnType<typeof initialValues>;

/**
 * Form thêm / sửa sân thể thao, chia mục như trình soạn của Airbnb (cùng kiểu form phòng). Ảnh chọn từ
 * thư viện media (tải lên vào thư mục `courts`); lưu qua Server Action `saveCourt`, backend kiểm tra
 * đầy đủ. Thanh lưu dính dưới đáy màn hình.
 */
export function CourtForm({
  court,
  categories,
  branches,
  amenities,
  services,
}: {
  court: Court | null;
  categories: SportCategory[];
  branches: Branch[];
  amenities: CourtAmenity[];
  services: CourtService[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => initialValues(court));
  const [amenityIds, setAmenityIds] = useState<string[]>(() => court?.amenityIds.map(String) ?? []);
  // Dịch vụ đã chọn → giá riêng của sân này (chuỗi trong ô nhập; trống = dùng giá của dịch vụ)
  const [serviceOverrides, setServiceOverrides] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (court?.services ?? []).map((s) => [String(s.serviceId), fromNumber(s.priceOverride)]),
    ),
  );
  const [photos, setPhotos] = useState<RoomPhoto[]>(() => court?.photos.map(photoFromMedia) ?? []);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setSaved(false);
    };

  // Danh mục đang dùng (giữ danh mục đã tắt nếu sân đang gán); ít lựa chọn thì hiện dạng nút
  const categoryOptions = categories
    .filter((c) => c.isActive || String(c.id) === values.sportCategoryId)
    .map((c) => ({ value: String(c.id), label: c.name }));
  const activeAmenities = amenities.filter((a) => a.isActive || amenityIds.includes(String(a.id)));
  const activeServices = services.filter((s) => s.isActive || String(s.id) in serviceOverrides);
  const selectedServiceIds = Object.keys(serviceOverrides);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const numbers = {
      lengthM: toDecimal(values.lengthM),
      widthM: toDecimal(values.widthM),
      capacity: toAmount(values.capacity),
      pricePerHour: toAmount(values.pricePerHour),
      peakPricePerHour: toAmount(values.peakPricePerHour),
      weekendPricePerHour: toAmount(values.weekendPricePerHour),
      latitude: toDecimal(values.latitude),
      longitude: toDecimal(values.longitude),
      sortOrder: toAmount(values.sortOrder) ?? 0,
    };
    const overrides = selectedServiceIds.map((id) => ({
      serviceId: Number(id),
      priceOverride: toAmount(serviceOverrides[id]),
    }));

    if (values.name.trim().length < 2) return setError("Vui lòng nhập tên sân.");
    if (!values.sportCategoryId) return setError("Vui lòng chọn danh mục (môn thể thao).");
    if (numbers.pricePerHour === null) return setError("Vui lòng nhập giá thuê mỗi giờ.");
    if (
      Object.values(numbers).some((n) => n !== null && Number.isNaN(n)) ||
      overrides.some((o) => o.priceOverride !== null && Number.isNaN(o.priceOverride))
    ) {
      return setError("Có ô số chưa đúng. Chỉ nhập chữ số, ví dụ 350000.");
    }
    if (
      [numbers.lengthM, numbers.widthM].some((n) => n !== null && n <= 0) ||
      (numbers.capacity !== null && (!Number.isInteger(numbers.capacity) || numbers.capacity < 1))
    ) {
      return setError("Kích thước phải lớn hơn 0 và sức chứa là số nguyên từ 1.");
    }
    if (
      [numbers.pricePerHour, numbers.peakPricePerHour, numbers.weekendPricePerHour].some(
        (n) => n !== null && n < 0,
      ) ||
      overrides.some((o) => o.priceOverride !== null && o.priceOverride < 0)
    ) {
      return setError("Giá không được âm.");
    }
    if (
      (numbers.latitude !== null && Math.abs(numbers.latitude) > 90) ||
      (numbers.longitude !== null && Math.abs(numbers.longitude) > 180)
    ) {
      return setError("Toạ độ chưa đúng: vĩ độ trong khoảng ±90, kinh độ trong khoảng ±180.");
    }
    if (!Number.isInteger(numbers.sortOrder) || numbers.sortOrder < 0) {
      return setError("Thứ tự hiển thị là số nguyên từ 0.");
    }
    if (photos.some((p) => p.status !== "completed" && p.status !== "failed")) {
      return setError("Ảnh đang tải lên hoặc đang xử lý, vui lòng đợi xong rồi lưu.");
    }
    if (photos.some((p) => p.status === "failed")) {
      return setError("Có ảnh bị lỗi, hãy tải lại hoặc xoá ảnh đó rồi lưu.");
    }

    const input: CourtInput = {
      name: values.name.trim(),
      sportCategoryId: Number(values.sportCategoryId),
      branchId: values.branchId ? Number(values.branchId) : null,
      shortDescription: toText(values.shortDescription),
      description: toText(values.description),
      lengthM: numbers.lengthM,
      widthM: numbers.widthM,
      surface: (values.surface || null) as CourtSurface | null,
      isIndoor: values.setting === "indoor",
      capacity: numbers.capacity,
      pricePerHour: numbers.pricePerHour,
      peakPricePerHour: numbers.peakPricePerHour,
      weekendPricePerHour: numbers.weekendPricePerHour,
      openTime: values.openTime || null,
      closeTime: values.closeTime || null,
      address: toText(values.address),
      latitude: numbers.latitude,
      longitude: numbers.longitude,
      mapUrl: toText(values.mapUrl),
      isActive: values.isActive,
      isFeatured: values.isFeatured,
      sortOrder: numbers.sortOrder,
      amenityIds: amenityIds.map(Number),
      services: overrides,
      photos: photos.flatMap((p) =>
        p.id === null
          ? []
          : [
              {
                id: p.id,
                altText: toText(p.altText),
                title: toText(p.title),
                caption: toText(p.caption),
              },
            ],
      ),
    };

    setPending(true);
    setError("");
    const result = await saveCourt(court?.id ?? null, input).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSaved(true);
    if (!court) router.replace(routes.adminCourt(result.data.id));
  };

  const remove = async () => {
    if (!court || deleting) return;
    setDeleting(true);
    const result = await deleteCourt(court.id).catch(() => null);
    setDeleting(false);
    if (!result || !result.ok) {
      setConfirmDelete(false);
      return setError(result ? result.message : "Không xoá được. Vui lòng thử lại.");
    }
    router.replace(routes.adminCourts);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col pb-28">
      <FormSection
        title="Ảnh"
        description={
          photos.length
            ? `${photos.length} ảnh · ảnh đầu tiên là ảnh bìa, kéo thả để đổi thứ tự.`
            : "Tải ảnh lên hoặc chọn từ thư viện. Ảnh đẹp, đủ sáng giúp khách chọn sân nhanh hơn."
        }
      >
        <RoomPhotos
          folder="courts"
          photos={photos}
          onChange={(update) => {
            setPhotos(update);
            setSaved(false);
          }}
        />
      </FormSection>

      <FormSection title="Thông tin cơ bản">
        <TextField label="Tên sân" value={values.name} onChange={set("name")} maxLength={255} />
        {categoryOptions.length > 0 && categoryOptions.length <= 6 ? (
          <ChoiceField
            label="Danh mục (môn thể thao)"
            value={values.sportCategoryId}
            onChange={set("sportCategoryId")}
            options={categoryOptions}
          />
        ) : (
          <SelectField
            label="Danh mục (môn thể thao)"
            value={values.sportCategoryId}
            onChange={set("sportCategoryId")}
            placeholder="Chọn danh mục"
            options={categoryOptions}
            hint={categories.length ? undefined : "Chưa có danh mục, thêm ở mục Danh mục sân."}
          />
        )}
        {categoryOptions.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Chưa có danh mục nào.{" "}
            <Link
              prefetch={false}
              href={routes.adminCourtCatalog}
              className="font-medium text-foreground underline"
            >
              Thêm ở mục Danh mục sân
            </Link>
          </p>
        )}
        <SelectField
          label="Chi nhánh"
          value={values.branchId}
          onChange={set("branchId")}
          placeholder="Chọn chi nhánh"
          clearLabel="Không gán chi nhánh"
          options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
          hint={branches.length ? undefined : "Chưa có chi nhánh nào, thêm ở mục Chi nhánh."}
        />
      </FormSection>

      <FormSection title="Mô tả" description="Hiện trên trang sân của website.">
        <TextAreaField
          label="Mô tả ngắn"
          value={values.shortDescription}
          onChange={set("shortDescription")}
          rows={2}
          maxLength={500}
        />
        <TextAreaField
          label="Mô tả chi tiết"
          value={values.description}
          onChange={set("description")}
          rows={6}
        />
      </FormSection>

      <FormSection title="Thông số sân">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Chiều dài"
            value={values.lengthM}
            onChange={set("lengthM")}
            inputMode="decimal"
            suffix="m"
          />
          <TextField
            label="Chiều rộng"
            value={values.widthM}
            onChange={set("widthM")}
            inputMode="decimal"
            suffix="m"
          />
          <SelectField
            label="Mặt sân"
            value={values.surface}
            onChange={set("surface")}
            placeholder="Chọn mặt sân"
            clearLabel="Chưa chọn"
            options={Object.entries(COURT_SURFACES).map(([value, label]) => ({ value, label }))}
          />
          <TextField
            label="Số người tối đa"
            value={values.capacity}
            onChange={set("capacity")}
            inputMode="numeric"
            suffix="người"
            hint="Ví dụ sân 7 người mỗi đội: 14."
          />
        </div>
        <ChoiceField
          label="Loại sân"
          value={values.setting}
          onChange={set("setting")}
          options={[
            { value: "outdoor", label: "Ngoài trời" },
            { value: "indoor", label: "Trong nhà" },
          ]}
        />
      </FormSection>

      <FormSection
        title="Giá và giờ mở cửa"
        description="Giá thuê mỗi giờ. Lịch đặt sân và khung giờ chi tiết sẽ làm ở đợt sau."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Giá mỗi giờ (ngày thường)"
            value={values.pricePerHour}
            onChange={set("pricePerHour")}
            inputMode="numeric"
            suffix="đ"
          />
          <TextField
            label="Giá giờ cao điểm"
            value={values.peakPricePerHour}
            onChange={set("peakPricePerHour")}
            inputMode="numeric"
            suffix="đ"
            hint="Để trống thì dùng giá ngày thường."
          />
          <TextField
            label="Giá cuối tuần"
            value={values.weekendPricePerHour}
            onChange={set("weekendPricePerHour")}
            inputMode="numeric"
            suffix="đ"
            hint="Để trống thì dùng giá ngày thường."
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Giờ mở cửa"
            type="time"
            value={values.openTime}
            onChange={set("openTime")}
          />
          <TextField
            label="Giờ đóng cửa"
            type="time"
            value={values.closeTime}
            onChange={set("closeTime")}
            hint="00:00 nghĩa là đóng lúc nửa đêm."
          />
        </div>
      </FormSection>

      <FormSection title="Vị trí">
        <TextField
          label="Địa chỉ"
          value={values.address}
          onChange={set("address")}
          maxLength={255}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Vĩ độ"
            value={values.latitude}
            onChange={set("latitude")}
            inputMode="decimal"
            placeholder="10.7769"
          />
          <TextField
            label="Kinh độ"
            value={values.longitude}
            onChange={set("longitude")}
            inputMode="decimal"
            placeholder="106.7009"
          />
        </div>
        <TextField
          label="Liên kết bản đồ"
          value={values.mapUrl}
          onChange={set("mapUrl")}
          maxLength={255}
          placeholder="https://maps.google.com/…"
        />
      </FormSection>

      <FormSection
        title="Tiện ích"
        description={activeAmenities.length ? `Đã chọn ${amenityIds.length} tiện ích.` : undefined}
      >
        {activeAmenities.length === 0 ? (
          <p className="text-muted-foreground">
            Chưa có tiện ích nào.{" "}
            <Link
              prefetch={false}
              href={routes.adminCourtCatalog}
              className="font-medium text-foreground underline"
            >
              Thêm ở mục Danh mục sân
            </Link>
          </p>
        ) : (
          <ToggleGroup
            type="multiple"
            value={amenityIds}
            onValueChange={(selected) => {
              setAmenityIds(selected);
              setSaved(false);
            }}
            aria-label="Tiện ích của sân"
            className="flex-wrap justify-start gap-2"
          >
            {activeAmenities.map((amenity) => (
              <ToggleGroupItem key={amenity.id} value={String(amenity.id)} className={PILL}>
                {amenity.name}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </FormSection>

      <FormSection
        title="Dịch vụ đi kèm"
        description="Dịch vụ thu thêm ngoài tiền sân. Mỗi sân có thể đặt giá riêng."
      >
        {activeServices.length === 0 ? (
          <p className="text-muted-foreground">
            Chưa có dịch vụ nào.{" "}
            <Link
              prefetch={false}
              href={routes.adminCourtCatalog}
              className="font-medium text-foreground underline"
            >
              Thêm ở mục Danh mục sân
            </Link>
          </p>
        ) : (
          <>
            <ToggleGroup
              type="multiple"
              value={selectedServiceIds}
              onValueChange={(selected) => {
                setServiceOverrides((current) =>
                  Object.fromEntries(selected.map((id) => [id, current[id] ?? ""])),
                );
                setSaved(false);
              }}
              aria-label="Dịch vụ của sân"
              className="flex-wrap justify-start gap-2"
            >
              {activeServices.map((service) => (
                <ToggleGroupItem key={service.id} value={String(service.id)} className={PILL}>
                  {service.name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {selectedServiceIds.length > 0 && (
              <ul className="grid gap-4 sm:grid-cols-2">
                {selectedServiceIds.map((id) => {
                  const service = services.find((s) => String(s.id) === id);
                  if (!service) return null;
                  return (
                    <li key={id}>
                      <TextField
                        label={`Giá ${service.name}`}
                        value={serviceOverrides[id]}
                        onChange={(value) => {
                          setServiceOverrides((current) => ({ ...current, [id]: value }));
                          setSaved(false);
                        }}
                        inputMode="numeric"
                        suffix="đ"
                        hint={`Để trống thì dùng giá chung: ${formatMoney(service.price)}${service.unit ? ` / ${service.unit}` : ""}.`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </FormSection>

      <FormSection title="Hiển thị">
        <SwitchRow
          label="Hiện trên website"
          description="Tắt để ẩn sân khỏi website, khách không đặt được."
          checked={values.isActive}
          onCheckedChange={set("isActive")}
        />
        <SwitchRow
          label="Sân nổi bật"
          description="Đưa lên các mục gợi ý trên trang chủ."
          checked={values.isFeatured}
          onCheckedChange={set("isFeatured")}
        />
        <TextField
          label="Thứ tự hiển thị"
          value={values.sortOrder}
          onChange={set("sortOrder")}
          inputMode="numeric"
          hint="Số nhỏ hiện trước."
          className="sm:max-w-48"
        />
      </FormSection>

      {court && (
        <FormSection
          title="Xoá sân"
          description="Sân bị ẩn khỏi website và danh sách; ảnh của sân được gỡ khỏi sân (vẫn còn trong thư viện)."
        >
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmDelete(true)}
            className="h-12 self-start rounded-xl px-5 text-base text-destructive"
          >
            Xoá sân này
          </Button>
        </FormSection>
      )}

      {/* Thanh lưu dính đáy như trình soạn của Airbnb; trên điện thoại nằm trên thanh điều hướng */}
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
              <Link prefetch={false} href={routes.adminCourts}>
                {court ? "Quay lại" : "Huỷ"}
              </Link>
            </Button>
            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="h-12 rounded-xl px-6 text-base"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              {court ? "Lưu" : "Tạo sân"}
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className={cn(brandFont.className, "rounded-3xl p-0 sm:max-w-md")}>
          <DialogHeader className="border-b px-6 py-5 text-left">
            <DialogTitle className="text-lg font-semibold">Xoá sân?</DialogTitle>
            <DialogDescription>
              {court ? `“${court.name}” sẽ bị ẩn khỏi website và danh sách sân.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 px-6 py-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmDelete(false)}
              className="h-12 rounded-xl px-5 text-base"
            >
              Không xoá
            </Button>
            <Button
              type="button"
              onClick={remove}
              disabled={deleting}
              aria-busy={deleting}
              className="h-12 rounded-xl bg-destructive px-5 text-base text-white hover:bg-destructive/90"
            >
              {deleting && <LoaderCircle aria-hidden className="animate-spin" />}
              Xoá sân
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
