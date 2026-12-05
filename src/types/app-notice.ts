/** Thông báo nội dung vào ứng dụng (`backend/src/app-notices`) */
export type AppNoticeItem = { title: string; image: string | null };

export type AppNotice = {
  id: number;
  title: string;
  description: string | null;
  items: AppNoticeItem[];
  updatedAt: string | null;
};

export type AppNoticePage = { items: AppNotice[]; total: number; page: number; limit: number };

export type AppNoticeInput = { title: string; description: string | null; items: AppNoticeItem[] };
