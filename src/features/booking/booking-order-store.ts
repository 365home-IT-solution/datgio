"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  type BookingOrder,
  type BookingStatus,
  isBookingOrder,
} from "@/features/booking/booking-order";

/**
 * Nơi giữ đơn đặt phòng MẪU trên trình duyệt (localStorage, còn sau khi đóng tab) để đi được luồng
 * xác nhận → thanh toán → chi tiết đơn và xem lại danh sách đơn khi chưa có API. Khi có API: tạo /
 * đọc đơn qua API theo tài khoản, bỏ file này.
 */

const KEY_PREFIX = "365home:booking:";
const CHANGE_EVENT = "365home:booking-change";

function read(id: string): string | null {
  try {
    return localStorage.getItem(KEY_PREFIX + id);
  } catch {
    return null;
  }
}

/** Mọi đơn đã lưu, gộp thành một chuỗi để `useSyncExternalStore` so sánh được */
function readAll(): string {
  try {
    const raws: string[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      const raw = key?.startsWith(KEY_PREFIX) ? localStorage.getItem(key) : null;
      if (raw) raws.push(raw);
    }
    return `[${raws.join(",")}]`;
  } catch {
    return "[]";
  }
}

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveBookingOrder(order: BookingOrder): boolean {
  try {
    localStorage.setItem(KEY_PREFIX + order.id, JSON.stringify(order));
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    // Trình duyệt chặn lưu trữ (chế độ riêng tư...): không đi tiếp được luồng mẫu
    return false;
  }
}

export function setBookingStatus(id: string, status: BookingStatus) {
  const order = parse(read(id) ?? "");
  if (!isBookingOrder(order)) return;
  saveBookingOrder({ ...order, status, paidAt: status === "paid" ? Date.now() : undefined });
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};

/**
 * Đơn theo mã. `undefined` = đang render ở server / chưa đọc được (hiện khung chờ);
 * `null` = không có đơn này trên trình duyệt.
 */
export function useBookingOrder(id: string): BookingOrder | null | undefined {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(id),
    () => undefined,
  );
  return useMemo(() => {
    if (raw === undefined) return undefined;
    const order = raw === null ? null : parse(raw);
    return isBookingOrder(order) ? order : null;
  }, [raw]);
}

/** Các đơn do tài khoản `owner` đặt, mới đặt trước. `undefined` khi render ở server. */
export function useBookingOrders(owner: string | null): BookingOrder[] | undefined {
  const raw = useSyncExternalStore(subscribe, readAll, () => undefined);
  return useMemo(() => {
    if (raw === undefined) return undefined;
    const list = parse(raw);
    if (!Array.isArray(list) || owner === null) return [];
    return list
      .filter(isBookingOrder)
      .filter((order) => order.owner === owner)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [raw, owner]);
}
