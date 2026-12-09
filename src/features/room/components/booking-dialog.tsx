"use client";

import { ArrowLeft, IdCard, Info, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useId, useState } from "react";
import { FieldErrors } from "@/components/form/field-errors";
import { FieldGroup, FloatingField } from "@/components/form/floating-field";
import { FormStep, type FormStepState } from "@/components/form/form-step";
import { ImagePicker } from "@/components/form/image-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccountStore } from "@/features/account/account-store";
import { useCustomer } from "@/features/auth/use-account";
import { maskPhone, newBookingId, type BookingOrder } from "@/features/booking/booking-order";
import { saveBookingOrder } from "@/features/booking/booking-order-store";
import { useRoomBooking } from "@/features/room/components/room-booking-context";
import { TripSummary } from "@/features/room/components/trip-summary";
import {
  roomPath,
  slotDateLabel,
  slotPrice,
  slotRange,
  slotTimeLabel,
} from "@/features/room/room-detail";
import { siteConfig } from "@/config/site";
import { routes } from "@/constants/routes";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

/** Số điện thoại Việt Nam: 10 số, bắt đầu bằng 0 (cho phép khoảng trắng / dấu chấm khi nhập) */
const PHONE_PATTERN = /^0\d{9}$/;
const normalizePhone = (value: string) => value.replace(/[\s.]/g, "");

const NEXT = "h-12 rounded-xl px-6 text-base font-semibold max-sm:w-full";
const STEP_COUNT = 3;

type Step = 1 | 2 | 3;
type Status = { tone: "error" | "info"; text: string } | null;

/**
 * "Xác nhận và đặt phòng" theo trang xác nhận của Airbnb: trang phủ toàn màn hình, cột trái là các
 * bước (`FormStep`), cột phải là thẻ tóm tắt chuyến đi dính khi cuộn. Điện thoại: thẻ tóm tắt lên
 * đầu, các bước bên dưới.
 *
 * Trường theo 365home.vn: họ tên, số điện thoại, số khách, mã giảm giá, ảnh CCCD (mặt có mã QR),
 * xác nhận điều khoản. Chưa có API đặt phòng / thanh toán: chỉ kiểm tra dữ liệu trên trình duyệt và
 * báo rõ là chưa gửi đi. Ảnh CCCD chỉ xem trước trên máy người dùng, không tải lên đâu cả.
 */
export function BookingDialog() {
  const { room, chosen, guests, serviceCounts, quote, checkoutOpen, setCheckoutOpen } =
    useRoomBooking();
  const router = useRouter();
  const id = useId();
  const [step, setStep] = useState<Step>(1);
  const { customer: user } = useCustomer();
  const openAuth = useAccountStore((state) => state.openAuth);
  // null = khách chưa sửa ô: lấy sẵn từ tài khoản đang đăng nhập (kể cả khi đăng nhập giữa chừng)
  const [nameInput, setName] = useState<string | null>(null);
  const [phoneInput, setPhone] = useState<string | null>(null);
  const name = nameInput ?? user?.fullName ?? "";
  const phone = phoneInput ?? (user ? formatPhone(user.phone) : "");
  const [errors, setErrors] = useState<{ name?: string; phone?: string; photo?: string }>({});
  const [idPhoto, setIdPhoto] = useState<File | null>(null);
  const [couponOpen, setCouponOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponStatus, setCouponStatus] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const submitContact = (event: React.FormEvent) => {
    event.preventDefault();
    const next = {
      name: name.trim() ? undefined : "Vui lòng nhập họ và tên.",
      phone: PHONE_PATTERN.test(normalizePhone(phone))
        ? undefined
        : "Số điện thoại gồm 10 số, bắt đầu bằng 0.",
    };
    setErrors(next);
    if (!next.name && !next.phone) setStep(idPhoto ? 3 : 2);
  };

  const submitIdentity = () => {
    if (!idPhoto) {
      setErrors((prev) => ({ ...prev, photo: "Vui lòng thêm ảnh CCCD mặt có mã QR." }));
      return;
    }
    setStep(3);
  };

  const submitBooking = (event: React.FormEvent) => {
    event.preventDefault();
    if (!agreed) {
      setStatus({ tone: "error", text: "Vui lòng xác nhận đã đọc và đồng ý nội quy, chính sách." });
      return;
    }
    if (chosen.length === 0) {
      setStatus({ tone: "error", text: "Bạn đã bỏ hết khung giờ, hãy chọn lại ở lịch đặt phòng." });
      return;
    }
    // Chưa có API đặt phòng: tạo đơn MẪU trên trình duyệt rồi sang trang thanh toán
    const order: BookingOrder = {
      id: newBookingId(),
      createdAt: Date.now(),
      status: "pending",
      owner: user?.phone ?? null,
      room: {
        name: room.name,
        listingName: room.listing.name,
        area: room.listing.area,
        position: room.listing.position,
        photo: room.photos[0] ?? null,
        href: roomPath(room),
        rating: room.listing.rating,
        reviewCount: room.listing.reviewCount,
      },
      slots: chosen
        .map(({ date, slot }) => ({
          date: slotDateLabel(date),
          time: slotTimeLabel(slot),
          price: slotPrice(room, slot),
          ...slotRange(date, slot),
        }))
        .sort((a, b) => a.startAt - b.startAt),
      guests,
      services: room.services
        .filter((service) => (serviceCounts[service.id] ?? 0) > 0)
        .map((service) => ({
          name: service.name,
          count: serviceCounts[service.id],
          total: service.price * serviceCounts[service.id],
        })),
      price: quote,
      contact: { name: name.trim(), phone: maskPhone(phone) },
    };
    if (!saveBookingOrder(order)) {
      setStatus({
        tone: "error",
        text: "Trình duyệt đang chặn lưu dữ liệu nên chưa tạo được đơn mẫu. Hãy tắt chế độ riêng tư và thử lại.",
      });
      return;
    }
    router.push(routes.bookingPayment(order.id));
  };

  const stateOf = (index: Step): FormStepState =>
    index === step ? "active" : index < step ? "done" : "upcoming";

  return (
    <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
      <DialogPortal>
        <DialogPrimitive.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-background text-foreground duration-300 ease-out outline-none data-open:animate-in data-open:slide-in-from-bottom lg:data-open:fade-in-0 lg:data-open:slide-in-from-bottom-8 data-closed:animate-out data-closed:slide-out-to-bottom lg:data-closed:fade-out-0 lg:data-closed:slide-out-to-bottom-8"
        >
          <DialogDescription className="sr-only">
            Ba bước: thông tin liên hệ, xác thực danh tính, xem lại và đặt phòng {room.name}.
          </DialogDescription>

          {/* Máy tính: thanh logo có đường kẻ như mẫu */}
          <div className="hidden h-20 items-center border-b px-12 lg:flex">
            <Image
              src="/logo.webp"
              alt={siteConfig.name}
              width={784}
              height={90}
              className="h-6 w-auto"
            />
          </div>
          {/* Điện thoại: nút X góc phải */}
          <div className="flex h-14 items-center justify-end px-4 lg:hidden">
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-full [&_svg]:size-4"
              >
                <X aria-hidden />
                <span className="sr-only">Đóng</span>
              </Button>
            </DialogClose>
          </div>

          <div className="mx-auto max-w-[1200px] px-6 pb-16 lg:px-10">
            <div className="flex items-center gap-4 lg:-ml-14 lg:pt-12">
              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="hidden size-10 rounded-full bg-muted hover:bg-muted/70 lg:inline-flex"
                >
                  <ArrowLeft aria-hidden />
                  <span className="sr-only">Quay lại trang phòng</span>
                </Button>
              </DialogClose>
              <DialogTitle className="text-[26px] leading-tight font-semibold lg:text-[32px]">
                Xác nhận và đặt phòng
              </DialogTitle>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-20">
              <aside aria-label="Tóm tắt đặt phòng" className="lg:order-2">
                <div className="lg:sticky lg:top-6">
                  <TripSummary />
                </div>
              </aside>

              <ol className="space-y-6">
                <FormStep
                  index={1}
                  total={STEP_COUNT}
                  title="Thông tin liên hệ"
                  state={stateOf(1)}
                  summary={`${name.trim()} · ${phone.trim()}`}
                  onEdit={() => setStep(1)}
                >
                  <form onSubmit={submitContact} noValidate>
                    {!user && (
                      <p className="mb-4 text-sm text-muted-foreground">
                        Đã có tài khoản?{" "}
                        <Button
                          type="button"
                          variant="link"
                          onClick={() => openAuth()}
                          className="h-auto p-0 font-semibold text-foreground underline"
                        >
                          Đăng nhập
                        </Button>{" "}
                        để điền sẵn thông tin.
                      </p>
                    )}
                    <FieldGroup>
                      <FloatingField
                        id={`${id}-name`}
                        label="Họ và tên"
                        value={name}
                        onChange={setName}
                        autoComplete="name"
                        error={errors.name}
                      />
                      <FloatingField
                        id={`${id}-phone`}
                        label="Số điện thoại"
                        value={phone}
                        onChange={setPhone}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        error={errors.phone}
                      />
                    </FieldGroup>
                    <FieldErrors errors={[errors.name, errors.phone]} />
                    <p className="mt-3 text-xs text-muted-foreground">
                      Dùng để gửi mã nhận phòng và liên hệ khi cần.
                    </p>
                    <div className="mt-6 flex justify-end">
                      <Button type="submit" className={NEXT}>
                        Tiếp tục
                      </Button>
                    </div>
                  </form>
                </FormStep>

                <FormStep
                  index={2}
                  total={STEP_COUNT}
                  title="Xác thực danh tính"
                  state={stateOf(2)}
                  summary={idPhoto ? "Đã thêm ảnh CCCD" : "Chưa có ảnh CCCD"}
                  onEdit={() => setStep(2)}
                >
                  <p className="text-sm text-muted-foreground">
                    Bắt buộc để hoàn tất nhận phòng. Thông tin CCCD được bảo mật để khai báo lưu
                    trú, xoá sau khi trả phòng.
                  </p>
                  <ImagePicker
                    id={`${id}-id-photo`}
                    label="Ảnh CCCD, mặt có mã QR"
                    hint="Chụp thẳng, đủ sáng, mã QR rõ nét"
                    icon={IdCard}
                    file={idPhoto}
                    onChange={(file) => {
                      setIdPhoto(file);
                      setErrors((prev) => ({ ...prev, photo: undefined }));
                    }}
                    error={errors.photo}
                    className="mt-4"
                  />
                  <FieldErrors errors={[errors.photo]} />
                  <div className="mt-6 flex justify-end">
                    <Button type="button" onClick={submitIdentity} className={NEXT}>
                      Tiếp tục
                    </Button>
                  </div>
                </FormStep>

                <FormStep
                  index={3}
                  total={STEP_COUNT}
                  title="Xem lại và đặt phòng"
                  state={stateOf(3)}
                >
                  <form onSubmit={submitBooking} noValidate className="space-y-5">
                    {couponOpen ? (
                      <div>
                        <div className="flex gap-2">
                          <FieldGroup className="min-w-0 flex-1">
                            <FloatingField
                              id={`${id}-coupon`}
                              label="Mã giảm giá"
                              value={coupon}
                              onChange={(value) => {
                                setCoupon(value.toUpperCase());
                                setCouponStatus(null);
                              }}
                              autoComplete="off"
                            />
                          </FieldGroup>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!coupon.trim()}
                            onClick={() =>
                              setCouponStatus(
                                "Chưa kiểm tra được mã: website chưa nối hệ thống đặt phòng.",
                              )
                            }
                            className="h-14 rounded-xl px-5 font-semibold"
                          >
                            Áp dụng
                          </Button>
                        </div>
                        {couponStatus && (
                          <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
                            {couponStatus}
                          </p>
                        )}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="link"
                        onClick={() => setCouponOpen(true)}
                        className="h-auto p-0 text-base font-medium text-foreground underline"
                      >
                        Thêm mã giảm giá
                      </Button>
                    )}

                    <div className="flex items-start gap-3">
                      <Checkbox
                        id={`${id}-agree`}
                        checked={agreed}
                        onCheckedChange={(value) => {
                          setAgreed(value === true);
                          setStatus(null);
                        }}
                        className="mt-0.5 size-5"
                      />
                      <label
                        htmlFor={`${id}-agree`}
                        className="text-sm leading-relaxed text-muted-foreground"
                      >
                        Tôi xác nhận đã đủ 18 tuổi (hoặc có người giám hộ đi cùng), đã đọc và đồng ý
                        với <span className="font-medium text-foreground underline">Nội quy</span>{" "}
                        và <span className="font-medium text-foreground underline">Chính sách</span>{" "}
                        của datgio.vn, bao gồm điều kiện hoàn tiền (hoàn từ 70% khi huỷ, 10% phí xử
                        lý).
                      </label>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Sau khi bấm Đặt phòng, bạn được chuyển sang quét mã QR để thanh toán; phòng
                      được giữ 15 phút chờ thanh toán.
                    </p>

                    {status && (
                      <p
                        role={status.tone === "error" ? "alert" : "status"}
                        className={cn(
                          "flex gap-2 rounded-xl p-4 text-sm",
                          status.tone === "error"
                            ? "bg-destructive/10 text-destructive"
                            : "bg-muted text-foreground",
                        )}
                      >
                        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                        {status.text}
                      </p>
                    )}

                    <Button
                      type="submit"
                      className="h-14 w-full rounded-xl text-base font-semibold"
                    >
                      Đặt phòng
                    </Button>
                  </form>
                </FormStep>
              </ol>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
