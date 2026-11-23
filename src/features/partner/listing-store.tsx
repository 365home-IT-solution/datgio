"use client";

import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { createStore, useStore, type StoreApi } from "zustand";
import { useDraftStore } from "./draft-store";
import { filesToPhotos } from "./listing-photos";
import { pickDraft, type ListingDraft, type StepId } from "./listing-draft";
import type { ListingPhoto } from "./partner-data";
import { usePartnerStore } from "./partner-store";

/** Phần chung giữa bản nháp đang tạo và bài đăng đang chỉnh sửa mà các màn hình bước dùng tới. */
export type EditableListing = ListingDraft & {
  photos: ListingPhoto[];
  update: (patch: Partial<ListingDraft>) => void;
  /** Chuyển tới màn hình khác (vd từ ưu đãi sang tạo ngày lễ ở bước giá) */
  goTo: (step: StepId) => void;
  addPhotos: (files: File[]) => Promise<void>;
  removePhoto: (id: string) => void;
  makeCover: (id: string) => void;
};

const ListingStoreContext = createContext<StoreApi<EditableListing> | null>(null);

/**
 * Các màn hình bước (tiêu đề, giá, ảnh...) đọc/ghi qua store này: mặc định là bản nháp đang tạo;
 * bọc trong `ListingStoreProvider` thì là bài đăng đang chỉnh sửa.
 */
export function useListingApi(): StoreApi<EditableListing> {
  return useContext(ListingStoreContext) ?? (useDraftStore as unknown as StoreApi<EditableListing>);
}

export function useListing<T>(selector: (state: EditableListing) => T): T {
  return useStore(useListingApi(), selector);
}

/**
 * Store chỉnh sửa một bài đăng đã đăng: mỗi thay đổi tự lưu vào `usePartnerStore`.
 * `onGoTo` nhận yêu cầu chuyển màn hình (trình chỉnh sửa đổi sang mục tương ứng).
 */
export function ListingStoreProvider({
  listingId,
  onGoTo,
  children,
}: {
  listingId: string;
  onGoTo?: (step: StepId) => void;
  children: React.ReactNode;
}) {
  const goToRef = useRef(onGoTo);
  useEffect(() => {
    goToRef.current = onGoTo;
  }, [onGoTo]);

  const api = useMemo(() => {
    const listing = usePartnerStore.getState().listings.find((item) => item.id === listingId);
    return createStore<EditableListing>()((set, get) => ({
      ...pickDraft(listing ?? ({} as ListingDraft)),
      photos: listing?.photos ?? [],
      update: (patch) => set(patch),
      goTo: (step) => goToRef.current?.(step),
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
    }));
  }, [listingId]);

  useEffect(
    () =>
      api.subscribe((state) =>
        usePartnerStore
          .getState()
          .updateListing(listingId, { ...pickDraft(state), photos: state.photos }),
      ),
    [api, listingId],
  );

  return <ListingStoreContext.Provider value={api}>{children}</ListingStoreContext.Provider>;
}
