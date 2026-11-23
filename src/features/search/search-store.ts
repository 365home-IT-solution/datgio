import { create } from "zustand";
import {
  DEFAULT_CRITERIA,
  startOfDay,
  type BookingMode,
  type RoomType,
  type SearchCriteria,
} from "./search-params";

export type GuestKind = "adults" | "children" | "infants";

export type SearchField = "location" | "date" | "guests";

type SearchState = SearchCriteria & {
  /** Khung chọn đang mở trên thanh tìm kiếm lớn */
  activeField: SearchField | null;
  setActiveField: (field: SearchField | null) => void;
  setMode: (mode: BookingMode) => void;
  setLocation: (slug: string) => void;
  /** Theo giờ / qua đêm: nhận và trả trong cùng một ngày */
  setDate: (date: Date) => void;
  /** Theo ngày: khoảng ngày nhận – trả */
  setRange: (checkIn: Date | null, checkOut: Date | null) => void;
  setGuestCount: (kind: GuestKind, count: number) => void;
  setRoomType: (roomType: RoomType) => void;
  clearDates: () => void;
  /** Điền lại từ URL trang tìm kiếm */
  hydrate: (criteria: SearchCriteria) => void;
  reset: () => void;
};

/** Lấy phần tiêu chí (bỏ hàm và trạng thái giao diện) để dựng URL / nhãn. */
export function selectCriteria(state: SearchState): SearchCriteria {
  return {
    mode: state.mode,
    locationSlug: state.locationSlug,
    checkIn: state.checkIn,
    checkOut: state.checkOut,
    adults: state.adults,
    children: state.children,
    infants: state.infants,
    roomType: state.roomType,
  };
}

/**
 * Trạng thái tìm kiếm dùng chung cho tab hình thức, thanh tìm kiếm lớn, thanh thu gọn và khung
 * tìm kiếm trên màn hình nhỏ. Store cấp module: phía server chỉ đọc giá trị mặc định, mọi thay
 * đổi đều xảy ra trong trình duyệt.
 */
export const useSearchStore = create<SearchState>()((set) => ({
  ...DEFAULT_CRITERIA,
  activeField: null,
  setActiveField: (activeField) => set({ activeField }),
  setMode: (mode) =>
    set((state) => ({
      mode,
      // Theo giờ / qua đêm chỉ có một ngày
      checkOut: mode === "day" ? state.checkOut : state.checkIn,
    })),
  setLocation: (locationSlug) => set({ locationSlug }),
  setDate: (date) => {
    const day = startOfDay(date);
    set({ checkIn: day, checkOut: day });
  },
  setRange: (checkIn, checkOut) =>
    set({
      checkIn: checkIn ? startOfDay(checkIn) : null,
      checkOut: checkOut ? startOfDay(checkOut) : null,
    }),
  setGuestCount: (kind, count) => set({ [kind]: count }),
  setRoomType: (roomType) => set({ roomType }),
  clearDates: () => set({ checkIn: null, checkOut: null }),
  hydrate: (criteria) => set({ ...criteria, activeField: null }),
  reset: () => set({ ...DEFAULT_CRITERIA, activeField: null }),
}));
