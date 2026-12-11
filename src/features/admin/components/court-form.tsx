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
import { emptySlot, fromDrafts, toDrafts } from "@/features/admin/unit-slots";
import { cn } from "@/lib/utils";
import {
  type Court,
  type CourtAmenity,
  type CourtInput,
  type CourtService,
  type Partner,
  type SportCategory,
} from "@/types/admin";
import {
  CancellationTiersEditor,
  draftToTiers,
  tiersToDraft,
  type TierDraft,
} from "./cancellation-tiers-editor";
import { CourtUnitsEditor, newUnitKey, type UnitDraft } from "./court-units-editor";
import {
  ChoiceField,
  FormSection,
  SelectField,
  SwitchRow,
  TextAreaField,
  TextField,
} from "./form-fields";
import { LocationFields } from "./location-fields";
import { photoFromMedia, RoomPhotos, type RoomPhoto } from "./room-photos";
import type { SearchOption } from "./search-select";

const PILL =
  "h-10 rounded-full border px-4 text-sm font-medium data-[state=on]:border-foreground data-[state=on]:bg-muted";

/** Giá trị form (chuỗi như trong ô nhập) dựng từ sân đang sửa, hoặc mặc định khi thêm mới */
function initialValues(court: Court | null) {
  return {
    name: court?.name ?? "",
    sportCategoryId: court ? String(court.category.id) : "",
    partnerId: court?.partner?.id ?? "",
    shortDescription: court?.shortDescription ?? "",
    description: court?.description ?? "",
    address: court?.address ?? "",
    wifi: court?.wifi ?? "",
    hotline: court?.hotline ?? "",
    mapUrl: court?.mapUrl ?? "",
    videoUrl: court?.videoUrl ?? "",
    videoRatio: court?.videoRatio ?? "",
    videoTitle: court?.videoTitle ?? "",
    latitude: fromNumber(court?.latitude),
    longitude: fromNumber(court?.longitude),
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
  amenities,
  services,
  partners,
}: {
  court: Court | null;
  categories: SportCategory[];
  amenities: CourtAmenity[];
  services: CourtService[];
  partners: Partner[];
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
  // Chính sách huỷ: mốc hoàn tiền riêng của chi nhánh (tắt = mặc định 70%)
  const [customTiers, setCustomTiers] = useState(() => !!court?.cancellationTiers?.length);
  const [tiers, setTiers] = useState<TierDraft[]>(() =>
    tiersToDraft(court?.cancellationTiers ?? null),
  );
  // Tỉnh/Thành phố và Phường/Xã (đơn vị hành chính hiện hành); lưu cả mã và tên
  const [location, setLocation] = useState<{
    province: SearchOption | null;
    ward: SearchOption | null;
  }>(() => ({
    province: court?.provinceCode
      ? { code: court.provinceCode, name: court.provinceName ?? "" }
      : null,
    ward: court?.wardCode ? { code: court.wardCode, name: court.wardName ?? "" } : null,
  }));
  // Sân chơi, mỗi sân chơi có khung giờ và giá riêng (thêm mới: một sân "Sân 1" với một khung giờ để điền)
  const [units, setUnits] = useState<UnitDraft[]>(() =>
    court?.units.length
      ? court.units.map((unit) => ({
          key: newUnitKey(),
          id: unit.id,
          name: unit.name,
          slots: toDrafts(unit.slots),
          fullDiscount: unit.fullBookingDiscount ?? "",
          bulk: (unit.bulkDiscountRules ?? []).map((rule) => ({
            slots: String(rule.slots),
            discount: String(rule.discount),
          })),
        }))
      : [
          {
            key: newUnitKey(),
            name: "Sân 1",
            slots: [emptySlot()],
            fullDiscount: "",
            bulk: [],
          },
        ],
  );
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
    if (!location.province) return setError("Vui lòng chọn Tỉnh/Thành phố.");
    if (!location.ward) return setError("Vui lòng chọn Phường/Xã.");
    if (
      Object.values(numbers).some((n) => n !== null && Number.isNaN(n)) ||
      overrides.some((o) => o.priceOverride !== null && Number.isNaN(o.priceOverride))
    ) {
      return setError("Có ô số chưa đúng. Chỉ nhập chữ số, ví dụ 350000.");
    }
    if (overrides.some((o) => o.priceOverride !== null && o.priceOverride < 0)) {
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
    const names = units.map((unit) => unit.name.trim().toLowerCase());
    if (names.some((name) => !name)) return setError("Nhập tên cho từng sân chơi.");
    if (new Set(names).size !== names.length) return setError("Tên sân chơi bị trùng.");
    const unitInputs: CourtInput["units"] = [];
    for (const unit of units) {
      const result = fromDrafts(unit.slots, `Khung giờ của ${unit.name.trim()}`);
      if ("error" in result) return setError(result.error);
      const full = unit.fullDiscount.trim();
      if (full && !/^(\d{1,3}(\.\d+)?%|\d{1,10})$/.test(full)) {
        return setError(`Giảm cả ngày của ${unit.name.trim()}: nhập 10% hoặc số tiền như 50000.`);
      }
      const bulk: { slots: number; discount: number }[] = [];
      for (const row of unit.bulk) {
        const count = Number(row.slots);
        const percent = Number(row.discount);
        if (!Number.isInteger(count) || count < 2 || !(percent >= 1 && percent <= 100)) {
          return setError(
            `Giảm theo số khung của ${unit.name.trim()}: từ 2 khung trở lên và giảm 1 đến 100%.`,
          );
        }
        bulk.push({ slots: count, discount: percent });
      }
      unitInputs.push({
        ...(unit.id ? { id: unit.id } : {}),
        name: unit.name.trim(),
        slots: result.slots,
        fullBookingDiscount: full || null,
        bulkDiscountRules: bulk,
      });
    }
    if (photos.some((p) => p.status !== "completed" && p.status !== "failed")) {
      return setError("Ảnh đang tải lên hoặc đang xử lý, vui lòng đợi xong rồi lưu.");
    }
    if (photos.some((p) => p.status === "failed")) {
      return setError("Có ảnh bị lỗi, hãy tải lại hoặc xoá ảnh đó rồi lưu.");
    }

    let cancellationTiers: CourtInput["cancellationTiers"] = null;
    if (customTiers) {
      const parsed = draftToTiers(tiers);
      if (!parsed.ok) return setError(parsed.message);
      cancellationTiers = parsed.tiers;
    }

    const input: CourtInput = {
      name: values.name.trim(),
      sportCategoryId: Number(values.sportCategoryId),
      partnerId: values.partnerId || null,
      shortDescription: toText(values.shortDescription),
      description: toText(values.description),
      provinceCode: location.province.code,
      provinceName: location.province.name,
      wardCode: location.ward.code,
      wardName: location.ward.name,
      address: toText(values.address),
      wifi: toText(values.wifi),
      hotline: toText(values.hotline),
      mapUrl: toText(values.mapUrl),
      videoUrl: toText(values.videoUrl),
      videoRatio: values.videoRatio || null,
      videoTitle: toText(values.videoTitle),
      latitude: numbers.latitude,
      longitude: numbers.longitude,
      isActive: values.isActive,
      isFeatured: values.isFeatured,
      sortOrder: numbers.sortOrder,
      cancellationTiers,
      amenityIds: amenityIds.map(Number),
      services: overrides,
      units: unitInputs,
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
      <div className="rounded-3xl bg-background p-5 md:p-8">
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
          <SelectField
            label="Đối tác"
            hint="Đối tác sở hữu chi nhánh này; dùng khi đặt sân (Đối tác, Chi nhánh, Sân). Để trống nếu chưa gán."
            value={values.partnerId}
            onChange={set("partnerId")}
            placeholder="Chưa gán đối tác"
            clearLabel="Bỏ gán đối tác"
            options={partners.map((partner) => ({ value: partner.id, label: partner.name }))}
          />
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

        <FormSection
          title="Tiện ích"
          description={
            activeAmenities.length ? `Đã chọn ${amenityIds.length} tiện ích.` : undefined
          }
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

        <FormSection
          title="Vị trí"
          description="Tỉnh/Thành phố và Phường/Xã theo đơn vị hành chính hiện hành (sau sáp nhập 2025). Toạ độ dùng để hiện sân trên bản đồ."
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
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Kinh độ"
              value={values.longitude}
              onChange={set("longitude")}
              inputMode="decimal"
              placeholder="106.7009"
            />
            <TextField
              label="Vĩ độ"
              value={values.latitude}
              onChange={set("latitude")}
              inputMode="decimal"
              placeholder="10.7769"
            />
          </div>
        </FormSection>

        <FormSection
          title="Liên hệ và giới thiệu"
          description="Hiện ở trang chi tiết sân: mật khẩu wifi, số hotline, link bản đồ và video giới thiệu."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Wifi" value={values.wifi} onChange={set("wifi")} maxLength={100} />
            <TextField
              label="Hotline"
              value={values.hotline}
              onChange={set("hotline")}
              maxLength={255}
              inputMode="tel"
            />
          </div>
          <TextField
            label="Link bản đồ"
            hint="Dán link Google Maps của sân."
            value={values.mapUrl}
            onChange={set("mapUrl")}
            maxLength={255}
          />
          <TextField
            label="Link video giới thiệu"
            hint="YouTube hoặc đường dẫn video."
            value={values.videoUrl}
            onChange={set("videoUrl")}
            maxLength={1000}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label="Tỉ lệ video"
              value={values.videoRatio}
              onChange={set("videoRatio")}
              placeholder="Mặc định (16:9)"
              clearLabel="Bỏ chọn"
              options={[
                { value: "16:9", label: "16:9 (ngang)" },
                { value: "9:16", label: "9:16 (dọc)" },
                { value: "4:3", label: "4:3" },
              ]}
            />
            <TextField
              label="Tiêu đề video"
              value={values.videoTitle}
              onChange={set("videoTitle")}
              maxLength={200}
            />
          </div>
        </FormSection>

        <FormSection
          title="Sân chơi"
          description="Một sân thể thao có thể có nhiều sân chơi (Sân 1, Sân 2…). Mỗi sân chơi có khung giờ cố định và giá cho từng khung."
        >
          <CourtUnitsEditor
            units={units}
            onChange={(next) => {
              setUnits(next);
              setSaved(false);
            }}
          />
        </FormSection>

        <FormSection
          title="Chính sách huỷ"
          description="Tiền hoàn cho khách khi huỷ đơn đã thanh toán, tính theo thời gian còn lại tới khung giờ đầu tiên."
        >
          <CancellationTiersEditor
            custom={customTiers}
            onCustomChange={setCustomTiers}
            tiers={tiers}
            onChange={setTiers}
          />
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
      </div>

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
