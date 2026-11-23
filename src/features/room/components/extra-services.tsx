"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/form/quantity-stepper";
import { useRoomBooking } from "@/features/room/components/room-booking-context";
import { formatVnd } from "@/features/search/listing";

/** Số dịch vụ hiện sẵn, phần còn lại mở bằng "Hiển thị tất cả" */
const PREVIEW_COUNT = 4;

/** Dịch vụ thêm kèm khi đặt phòng (nước, đồ ăn nhẹ, trang trí...), chọn số lượng từng món. */
export function ExtraServices() {
  const { room, serviceCounts, setServiceCount } = useRoomBooking();
  const [expanded, setExpanded] = useState(false);
  const services = expanded ? room.services : room.services.slice(0, PREVIEW_COUNT);

  if (room.services.length === 0) return null;

  return (
    <div>
      <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
        {services.map((service) => (
          <li key={service.id} className="flex items-center justify-between gap-4 py-2">
            <div className="min-w-0">
              <p className="truncate">{service.name}</p>
              <p className="text-sm text-muted-foreground">{formatVnd(service.price)} / lần</p>
            </div>
            <QuantityStepper
              label={service.name}
              value={serviceCounts[service.id] ?? 0}
              max={20}
              onChange={(count) => setServiceCount(service.id, count)}
            />
          </li>
        ))}
      </ul>
      {room.services.length > PREVIEW_COUNT && (
        <Button
          type="button"
          variant="secondary"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-6 h-11 rounded-lg px-5 font-medium"
        >
          {expanded ? "Thu gọn" : `Hiển thị tất cả ${room.services.length} dịch vụ`}
        </Button>
      )}
    </div>
  );
}
