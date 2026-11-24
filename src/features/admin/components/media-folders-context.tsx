"use client";

import { createContext, useContext } from "react";
import type { MediaFolder } from "@/types/admin";

const MediaFoldersContext = createContext<MediaFolder[]>([]);

/** Chia sẻ cây thư mục ảnh cho các thành phần của trang thư viện (lưới ảnh, chi tiết, khu tải lên) */
export function MediaFoldersProvider({
  folders,
  children,
}: {
  folders: MediaFolder[];
  children: React.ReactNode;
}) {
  return <MediaFoldersContext.Provider value={folders}>{children}</MediaFoldersContext.Provider>;
}

export const useMediaFolders = () => useContext(MediaFoldersContext);
