"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { saveRoom } from "@/app/admin/actions";
import { routes } from "@/constants/routes";
import { fromNumber, toAmount, toDecimal, toText } from "@/features/admin/format";
import { cn } from "@/lib/utils";
import {
  PRICE_UNITS,
  type Amenity,
  type Branch,
  type Room,
  type RoomInput,
  type RoomType,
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

type Special = { key: number; title: string; description: string };

/** Giá trị form (chuỗi như trong ô nhập) dựng từ phòng đang sửa, hoặc mặc định khi thêm mới */
function initialValues(room: Room | null) {
  return {
    name: room?.name ?? "",
    branchId: room?.branch ? String(room.branch.id) : "",
    roomTypeId: room?.roomType ? String(room.roomType.id) : "",
    bedType: room?.bedType ?? "",
    areaSqm: fromNumber(room?.areaSqm),
    shortDescription: room?.shortDescription ?? "",
    description: room?.description ?? "",
    price: fromNumber(room?.price),
    priceUnit: room?.priceUnit ?? "night",
    fullDayPrice: fromNumber(room?.fullDayPrice),
    discount: fromNumber(room?.discount),
    vat: fromNumber(room?.vat),
    wifi: room?.wifi ?? "",
    hotline: room?.hotline ?? "",
    address: room?.address ?? "",
    checkin: room?.checkin ?? "14:00",
    checkout: room?.checkout ?? "12:00",
    depositOneNight: fromNumber(room ? room.depositOneNight : 100),
    depositMultiNight: fromNumber(room ? room.depositMultiNight : 50),
    depositMinNights: fromNumber(room ? room.depositMinNights : 2),
    isActive: room?.isActive ?? true,
    isTrend: room?.isTrend ?? false,
  };
}

type Values = ReturnType<typeof initialValues>;

/**
 * Form thêm / sửa phòng, chia mục như trình soạn chỗ ở của Airbnb. Lưu qua Server Action `saveRoom`
 * (backend kiểm tra đầy đủ); thanh lưu dính dưới đáy màn hình.
 */
export function RoomForm({
  room,
  branches,
  roomTypes,
  amenities,
}: {
  room: Room | null;
  branches: Branch[];
  roomTypes: RoomType[];
  amenities: Amenity[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => initialValues(room));
  const [amenityIds, setAmenityIds] = useState<string[]>(() => room?.amenityIds.map(String) ?? []);
  const [specials, setSpecials] = useState<Special[]>(
    () =>
      room?.specials.map((s, i) => ({
        key: i,
        title: s.title,
        description: s.description ?? "",
      })) ?? [],
  );
  const [nextKey, setNextKey] = useState(room?.specials.length ?? 0);
  const [photos, setPhotos] = useState<RoomPhoto[]>(() => room?.photos.map(photoFromMedia) ?? []);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) => {
      setValues((current) => ({ ...current, [key]: value }));
      setSaved(false);
    };

  // Loại phòng đang dùng (giữ loại đã tắt nếu phòng đang gán); ít lựa chọn thì hiện dạng nút
  const typeOptions = roomTypes
    .filter((t) => t.isActive || String(t.id) === values.roomTypeId)
    .map((t) => ({ value: String(t.id), label: t.name }));

  // Tiện ích theo nhóm (amenity_type); tiện ích đã tắt chỉ hiện nếu phòng đang dùng
  const groups = new Map<string, Amenity[]>();
  for (const amenity of amenities) {
    if (!amenity.isActive && !amenityIds.includes(String(amenity.id))) continue;
    groups.set(amenity.type, [...(groups.get(amenity.type) ?? []), amenity]);
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const numbers = {
      areaSqm: toDecimal(values.areaSqm),
      price: toAmount(values.price),
      fullDayPrice: toAmount(values.fullDayPrice),
      discount: toAmount(values.discount),
      vat: toDecimal(values.vat),
      depositOneNight: toAmount(values.depositOneNight),
      depositMultiNight: toAmount(values.depositMultiNight),
      depositMinNights: toAmount(values.depositMinNights),
    };
    if (values.name.trim().length < 2) return setError("Vui lòng nhập tên phòng.");
    if (Object.values(numbers).some((n) => n !== null && Number.isNaN(n))) {
      return setError("Có ô số chưa đúng. Chỉ nhập chữ số, ví dụ 350000.");
    }
    if (photos.some((p) => p.status !== "completed" && p.status !== "failed")) {
      return setError("Ảnh đang tải lên hoặc đang xử lý, vui lòng đợi xong rồi lưu.");
    }
    if (photos.some((p) => p.status === "failed")) {
      return setError("Có ảnh bị lỗi, hãy tải lại hoặc xoá ảnh đó rồi lưu.");
    }
    if (specials.some((s) => !s.title.trim())) {
      return setError("Đặc điểm nổi bật cần có tên (hoặc xoá dòng trống).");
    }

    const input: RoomInput = {
      ...numbers,
      name: values.name.trim(),
      branchId: values.branchId ? Number(values.branchId) : null,
      roomTypeId: values.roomTypeId ? Number(values.roomTypeId) : null,
      bedType: toText(values.bedType),
      shortDescription: toText(values.shortDescription),
      description: toText(values.description),
      priceUnit: values.priceUnit || null,
      wifi: toText(values.wifi),
      hotline: toText(values.hotline),
      address: toText(values.address),
      checkin: values.checkin || null,
      checkout: values.checkout || null,
      isActive: values.isActive,
      isTrend: values.isTrend,
      amenityIds: amenityIds.map(Number),
      specials: specials.map((s) => ({
        title: s.title.trim(),
        description: toText(s.description),
        icon: null,
      })),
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
    const result = await saveRoom(room?.id ?? null, input).catch(() => null);
    setPending(false);
    if (!result) return setError("Không lưu được. Vui lòng thử lại.");
    if (!result.ok) return setError(result.message);
    setSaved(true);
    if (!room) router.replace(routes.adminRoom(result.data.id));
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col pb-28">
      <div className="rounded-3xl bg-background p-5 md:p-8">
        <FormSection
          title="Ảnh"
          description={
            photos.length
              ? `${photos.length} ảnh · ảnh đầu tiên là ảnh bìa, kéo thả để đổi thứ tự.`
              : "Ảnh đẹp, đủ sáng giúp khách chọn phòng nhanh hơn. Nên có ít nhất 5 ảnh."
          }
        >
          <RoomPhotos
            photos={photos}
            onChange={(update) => {
              setPhotos(update);
              setSaved(false);
            }}
          />
        </FormSection>

        <FormSection title="Thông tin cơ bản">
          <TextField label="Tên phòng" value={values.name} onChange={set("name")} maxLength={255} />
          {typeOptions.length > 0 && typeOptions.length <= 6 ? (
            <ChoiceField
              label="Loại phòng"
              value={values.roomTypeId}
              onChange={set("roomTypeId")}
              options={typeOptions}
            />
          ) : (
            <SelectField
              label="Loại phòng"
              value={values.roomTypeId}
              onChange={set("roomTypeId")}
              placeholder="Chọn loại phòng"
              clearLabel="Không chọn loại"
              options={typeOptions}
              hint={roomTypes.length ? undefined : "Chưa có loại phòng, thêm ở mục Danh mục."}
            />
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <SelectField
              label="Chi nhánh"
              value={values.branchId}
              onChange={set("branchId")}
              placeholder="Chọn chi nhánh"
              clearLabel="Không gán chi nhánh"
              options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
              hint={branches.length ? undefined : "Chưa có chi nhánh nào, thêm ở mục Chi nhánh."}
            />

            <TextField
              label="Giường"
              value={values.bedType}
              onChange={set("bedType")}
              placeholder="1 giường đôi"
            />
            <TextField
              label="Diện tích"
              value={values.areaSqm}
              onChange={set("areaSqm")}
              inputMode="decimal"
              suffix="m²"
            />
          </div>
        </FormSection>

        <FormSection title="Mô tả" description="Hiện trên trang phòng của website.">
          <TextAreaField
            label="Mô tả ngắn"
            value={values.shortDescription}
            onChange={set("shortDescription")}
            rows={2}
            maxLength={1000}
          />
          <TextAreaField
            label="Mô tả chi tiết"
            value={values.description}
            onChange={set("description")}
            rows={6}
          />
        </FormSection>

        <FormSection title="Giá" description="Giá theo khung giờ và theo ngày sẽ làm ở đợt sau.">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Tính giá theo</span>
            <ToggleGroup
              type="single"
              value={values.priceUnit}
              onValueChange={(value) => value && set("priceUnit")(value)}
              aria-label="Đơn vị giá"
              className="flex-wrap gap-2"
            >
              {Object.entries(PRICE_UNITS).map(([value, label]) => (
                <ToggleGroupItem key={value} value={value} className={PILL}>
                  Theo {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Giá cơ bản"
              value={values.price}
              onChange={set("price")}
              inputMode="numeric"
              suffix="đ"
            />
            <TextField
              label="Giá cả ngày"
              value={values.fullDayPrice}
              onChange={set("fullDayPrice")}
              inputMode="numeric"
              suffix="đ"
            />
            <TextField
              label="Giảm giá"
              value={values.discount}
              onChange={set("discount")}
              inputMode="numeric"
              suffix="đ"
            />
            <TextField
              label="VAT"
              value={values.vat}
              onChange={set("vat")}
              inputMode="decimal"
              suffix="%"
            />
          </div>
        </FormSection>

        <FormSection title="Nhận phòng, trả phòng và đặt cọc">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Giờ nhận phòng"
              type="time"
              value={values.checkin}
              onChange={set("checkin")}
            />
            <TextField
              label="Giờ trả phòng"
              type="time"
              value={values.checkout}
              onChange={set("checkout")}
            />
            <TextField
              label="Cọc khi đặt 1 đêm"
              value={values.depositOneNight}
              onChange={set("depositOneNight")}
              inputMode="numeric"
              suffix="%"
            />
            <TextField
              label="Cọc khi đặt nhiều đêm"
              value={values.depositMultiNight}
              onChange={set("depositMultiNight")}
              inputMode="numeric"
              suffix="%"
            />
            <TextField
              label="Số đêm tính là nhiều đêm"
              value={values.depositMinNights}
              onChange={set("depositMinNights")}
              inputMode="numeric"
              suffix="đêm"
              hint="Từ số đêm này trở lên thì dùng mức cọc nhiều đêm."
            />
          </div>
        </FormSection>

        <FormSection
          title="Tiện ích"
          description={amenities.length ? `Đã chọn ${amenityIds.length} tiện ích.` : undefined}
        >
          {groups.size === 0 ? (
            <p className="text-muted-foreground">
              Chưa có tiện ích nào.{" "}
              <Link
                prefetch={false}
                href={routes.adminCatalog}
                className="font-medium text-foreground underline"
              >
                Thêm ở mục Danh mục
              </Link>
            </p>
          ) : (
            [...groups].map(([type, items]) => (
              <div key={type} className="flex flex-col gap-3">
                <h3 className="font-medium">{type}</h3>
                <ToggleGroup
                  type="multiple"
                  value={amenityIds.filter((id) => items.some((a) => String(a.id) === id))}
                  onValueChange={(selected) => {
                    const inGroup = new Set(items.map((a) => String(a.id)));
                    setAmenityIds((current) => [
                      ...current.filter((id) => !inGroup.has(id)),
                      ...selected,
                    ]);
                    setSaved(false);
                  }}
                  aria-label={`Tiện ích nhóm ${type}`}
                  className="flex-wrap justify-start gap-2"
                >
                  {items.map((amenity) => (
                    <ToggleGroupItem key={amenity.id} value={String(amenity.id)} className={PILL}>
                      {amenity.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            ))
          )}
        </FormSection>

        <FormSection
          title="Đặc điểm nổi bật"
          description="Vài điểm khiến phòng khác biệt, ví dụ: ban công riêng, bồn tắm, view sông."
        >
          {specials.length > 0 && (
            <ul className="flex flex-col gap-3">
              {specials.map((special, index) => (
                <li key={special.key} className="flex items-start gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-[1fr_1.5fr]">
                    <Input
                      aria-label={`Tên đặc điểm ${index + 1}`}
                      placeholder="Tên đặc điểm"
                      value={special.title}
                      maxLength={255}
                      onChange={(event) =>
                        setSpecials((list) =>
                          list.map((s) =>
                            s.key === special.key ? { ...s, title: event.target.value } : s,
                          ),
                        )
                      }
                      className="h-12 rounded-xl px-4 text-base md:text-base"
                    />
                    <Input
                      aria-label={`Mô tả đặc điểm ${index + 1}`}
                      placeholder="Mô tả ngắn (không bắt buộc)"
                      value={special.description}
                      maxLength={1000}
                      onChange={(event) =>
                        setSpecials((list) =>
                          list.map((s) =>
                            s.key === special.key ? { ...s, description: event.target.value } : s,
                          ),
                        )
                      }
                      className="h-12 rounded-xl px-4 text-base md:text-base"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Xoá đặc điểm ${index + 1}`}
                    onClick={() => setSpecials((list) => list.filter((s) => s.key !== special.key))}
                    className="size-12 shrink-0 rounded-full"
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSpecials((list) => [...list, { key: nextKey, title: "", description: "" }]);
              setNextKey((key) => key + 1);
            }}
            className="h-12 self-start rounded-xl px-5 text-base"
          >
            <Plus aria-hidden />
            Thêm đặc điểm
          </Button>
        </FormSection>

        <FormSection title="Liên hệ và vị trí">
          <TextField
            label="Địa chỉ"
            value={values.address}
            onChange={set("address")}
            maxLength={255}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              label="Hotline"
              value={values.hotline}
              onChange={set("hotline")}
              inputMode="tel"
            />
            <TextField label="Tên wifi" value={values.wifi} onChange={set("wifi")} />
          </div>
        </FormSection>

        <FormSection title="Hiển thị">
          <SwitchRow
            label="Hiện trên website"
            description="Tắt để ẩn phòng khỏi website, khách không đặt được."
            checked={values.isActive}
            onCheckedChange={set("isActive")}
          />
          <SwitchRow
            label="Phòng nổi bật"
            description="Đưa lên các mục gợi ý trên trang chủ."
            checked={values.isTrend}
            onCheckedChange={set("isTrend")}
          />
        </FormSection>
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
              <Link prefetch={false} href={routes.adminRooms}>
                {room ? "Quay lại" : "Huỷ"}
              </Link>
            </Button>
            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
              className="h-12 rounded-xl px-6 text-base"
            >
              {pending && <LoaderCircle aria-hidden className="animate-spin" />}
              {room ? "Lưu" : "Tạo phòng"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
