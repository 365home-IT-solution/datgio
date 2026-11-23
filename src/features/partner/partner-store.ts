import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { indexedDbStorage } from "@/lib/browser-storage";
import type { ListingDraft } from "./listing-draft";
import {
  EMPTY_GUIDE,
  EMPTY_PROFILE,
  type ArrivalGuide,
  type Booking,
  type Conversation,
  type Listing,
  type ListingPhoto,
  type PartnerProfile,
} from "./partner-data";

type PartnerState = {
  listings: Listing[];
  bookings: Booking[];
  conversations: Conversation[];
  profile: PartnerProfile;
  /** Đăng phòng từ bản nháp; trả về id bài đăng mới */
  addListing: (draft: ListingDraft, photos: ListingPhoto[]) => string;
  updateListing: (id: string, patch: Partial<Listing>) => void;
  updateGuide: (id: string, patch: Partial<ArrivalGuide>) => void;
  /** Đóng/mở ngày hoặc khoá/mở khung giờ (khoá xem `blockKey`) */
  setBlocked: (id: string, keys: string[], blocked: boolean) => void;
  updateProfile: (patch: Partial<PartnerProfile>) => void;
  sendMessage: (conversationId: string, text: string) => void;
  markRead: (conversationId: string) => void;
  setArchived: (conversationId: string, archived: boolean) => void;
  /** Mẫu tin nhắn trả lời nhanh */
  quickReplies: string[];
  setQuickReplies: (replies: string[]) => void;
};

const DEFAULT_QUICK_REPLIES = [
  "Cảm ơn bạn đã đặt phòng! Mình sẽ gửi hướng dẫn nhận phòng trước ngày đến.",
  "Bạn có thể nhận phòng từ giờ nhận phòng ghi trong bài đăng nhé.",
];

/**
 * Dữ liệu khu quản lý của đối tác. Chưa có máy chủ: lưu trong IndexedDB của trình duyệt này.
 * Lượt đặt và tin nhắn sẽ đến từ khách khi có hệ thống đặt phòng; hiện luôn rỗng.
 */
export const usePartnerStore = create<PartnerState>()(
  persist(
    (set, get) => {
      const patchListing = (id: string, change: (listing: Listing) => Partial<Listing>) =>
        set({
          listings: get().listings.map((listing) =>
            listing.id === id ? { ...listing, ...change(listing) } : listing,
          ),
        });
      return {
        listings: [],
        bookings: [],
        conversations: [],
        profile: EMPTY_PROFILE,
        quickReplies: DEFAULT_QUICK_REPLIES,
        setQuickReplies: (quickReplies) => set({ quickReplies }),
        setArchived: (conversationId, archived) =>
          set({
            conversations: get().conversations.map((conversation) =>
              conversation.id === conversationId ? { ...conversation, archived } : conversation,
            ),
          }),
        addListing: (draft, photos) => {
          const id = crypto.randomUUID();
          const listing: Listing = {
            ...draft,
            id,
            photos,
            status: "pending",
            createdAt: new Date().toISOString(),
            approvedAt: null,
            guide: EMPTY_GUIDE,
            blocked: [],
          };
          set({ listings: [listing, ...get().listings] });
          return id;
        },
        updateListing: (id, patch) => patchListing(id, () => patch),
        updateGuide: (id, patch) =>
          patchListing(id, (listing) => ({ guide: { ...listing.guide, ...patch } })),
        setBlocked: (id, keys, blocked) =>
          patchListing(id, (listing) => {
            const next = new Set(listing.blocked);
            keys.forEach((key) => (blocked ? next.add(key) : next.delete(key)));
            return { blocked: [...next].sort() };
          }),
        updateProfile: (patch) => set({ profile: { ...get().profile, ...patch } }),
        sendMessage: (conversationId, text) =>
          set({
            conversations: get().conversations.map((conversation) =>
              conversation.id === conversationId
                ? {
                    ...conversation,
                    messages: [
                      ...conversation.messages,
                      {
                        id: crypto.randomUUID(),
                        from: "host",
                        text,
                        at: new Date().toISOString(),
                      },
                    ],
                  }
                : conversation,
            ),
          }),
        markRead: (conversationId) =>
          set({
            conversations: get().conversations.map((conversation) =>
              conversation.id === conversationId ? { ...conversation, unread: 0 } : conversation,
            ),
          }),
      };
    },
    {
      name: "365home-partner-data",
      version: 1,
      storage: createJSONStorage(() => indexedDbStorage),
      skipHydration: true,
      // Hồ sơ lưu từ bản cũ chỉ có phần CCCD → bổ sung các trường mới, giữ dữ liệu đã nhập
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PartnerState>;
        return { ...current, ...saved, profile: { ...EMPTY_PROFILE, ...saved.profile } };
      },
      partialize: (state) => ({
        listings: state.listings,
        bookings: state.bookings,
        conversations: state.conversations,
        quickReplies: state.quickReplies,
        profile: state.profile,
      }),
    },
  ),
);
