import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { indexedDbStorage } from "@/lib/browser-storage";
import {
  AMENITY_IDS,
  EMPTY_DRAFT,
  pickDraft,
  STEPS,
  type ListingDraft,
  type StepId,
} from "./listing-draft";
import { filesToPhotos } from "./listing-photos";
import type { ListingPhoto } from "./partner-data";

export type DraftPhoto = ListingPhoto;

export type DraftState = ListingDraft & {
  step: StepId;
  /** Ảnh đã thu nhỏ thành data URL, lưu cùng bản nháp (tải lại trang vẫn còn) */
  photos: ListingPhoto[];
  update: (patch: Partial<ListingDraft>) => void;
  goTo: (step: StepId) => void;
  next: () => void;
  back: () => void;
  addPhotos: (files: File[]) => Promise<void>;
  removePhoto: (id: string) => void;
  makeCover: (id: string) => void;
  /** Xoá bản nháp sau khi đã đăng phòng (giữ đăng nhập) */
  reset: () => void;
};

const stepIndex = (step: StepId) => STEPS.findIndex((item) => item.id === step);

/** Bản nháp bài đăng đang tạo, lưu trong IndexedDB để đối tác thoát ra rồi vào lại vẫn tiếp tục. */
export const useDraftStore = create<DraftState>()(
  persist(
    (set, get) => ({
      ...EMPTY_DRAFT,
      step: "welcome",
      photos: [],
      update: (patch) => set(patch),
      goTo: (step) => set({ step }),
      next: () => set({ step: STEPS[Math.min(stepIndex(get().step) + 1, STEPS.length - 1)].id }),
      // Không quay về màn đăng nhập khi đã đăng nhập
      back: () => set({ step: STEPS[Math.max(stepIndex(get().step) - 1, 1)].id }),
      addPhotos: async (files) => {
        const photos = await filesToPhotos(files);
        set({ photos: [...get().photos, ...photos] });
      },
      removePhoto: (id) => set({ photos: get().photos.filter((item) => item.id !== id) }),
      makeCover: (id) => {
        const photos = get().photos;
        const photo = photos.find((item) => item.id === id);
        if (photo) set({ photos: [photo, ...photos.filter((item) => item.id !== id)] });
      },
      reset: () => set({ ...EMPTY_DRAFT, step: "welcome", photos: [] }),
    }),
    {
      name: "365home-partner-draft",
      version: 3,
      // v2 bỏ bước "Bạn sẽ ở cùng ai"; bản nháp đang dừng ở bước đó chuyển sang phần 2.
      // v3 bỏ một số tiện ích: loại các mã không còn trong danh sách khỏi bản nháp
      migrate: (persisted) => {
        const draft = persisted as { step?: string; amenities?: string[] };
        if (draft.step === "companions") draft.step = "step2-intro";
        draft.amenities = draft.amenities?.filter((id) => AMENITY_IDS.has(id));
        return draft as never;
      },
      storage: createJSONStorage(() => indexedDbStorage),
      // Bản nháp nằm trong trình duyệt → nạp sau khi trang đã hydrate để server và client khớp nhau
      skipHydration: true,
      partialize: (state) => ({ ...pickDraft(state), step: state.step, photos: state.photos }),
    },
  ),
);
