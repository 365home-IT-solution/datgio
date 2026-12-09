export type Paged<T> = { items: T[]; total: number; page: number; limit: number };
export type WaitlistRow = {
  id: number;
  customerName: string | null;
  phone: string;
  courtName: string;
  unitName: string;
  date: string;
  time: string;
  notifiedAt: string | null;
  createdAt: string;
};
export type WishlistRow = {
  id: number;
  customerName: string | null;
  phone: string;
  courtName: string;
  createdAt: string;
};
export type GuestRow = {
  id: number;
  fullName: string | null;
  phone: string | null;
  provinceName: string | null;
  accountName: string | null;
  accountPhone: string | null;
  createdAt: string | null;
};
export type NotificationRow = {
  id: number;
  kind: string;
  title: string;
  body: string;
  phone: string;
  customerName: string | null;
  bookingId: number | null;
  readAt: string | null;
  createdAt: string;
};
export type CommentRow = {
  id: number;
  name: string | null;
  text: string | null;
  isVisible: boolean;
  isPinned: boolean;
  target: string;
  createdAt: string | null;
  replies: { id: number; name: string | null; text: string | null; createdAt: string | null }[];
};
export type ProvinceRow = {
  id: number;
  code: number | null;
  name: string;
  slug: string;
  divisionType: string | null;
  phoneCode: number | null;
  image: string | null;
  latitude: number | null;
  longitude: number | null;
  wardCount: number;
};
