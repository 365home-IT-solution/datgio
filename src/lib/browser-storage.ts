import type { StateStorage } from "zustand/middleware";

/** localStorage có thể bị chặn (chế độ riêng tư, chặn dữ liệu trang): khi đó bỏ qua, không lỗi. */
export const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {}
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {}
  },
};

const DB_NAME = "365home";
const STORE = "kv";
let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * IndexedDB dạng khoá–giá trị cho zustand `persist`. Dùng thay localStorage khi dữ liệu lớn (ảnh),
 * vì localStorage chỉ khoảng 5 MB. Bị chặn thì bỏ qua, không lỗi.
 */
export const indexedDbStorage: StateStorage = {
  getItem: async (name) => {
    try {
      return ((await run("readonly", (store) => store.get(name))) as string | undefined) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (name, value) => {
    try {
      await run("readwrite", (store) => store.put(value, name));
    } catch {}
  },
  removeItem: async (name) => {
    try {
      await run("readwrite", (store) => store.delete(name));
    } catch {}
  },
};
