/** Thông tin kết nối Frigate đã giải mã, chỉ dùng trong tiến trình (không ghi log, không trả ra API) */
export type FrigateConnection = {
  baseUrl: string;
  username: string | null;
  password: string | null;
};

export type FrigateEvent = { id?: string; start_time?: number; label?: string };

const TIMEOUT_MS = 5000;

/** Cookie đăng nhập theo địa chỉ + tài khoản, giữ trong bộ nhớ để không đăng nhập lại mỗi lượt quét */
const cookies = new Map<string, string>();

const cacheKey = (connection: FrigateConnection) =>
  `${connection.baseUrl}|${connection.username ?? ""}`;

const root = (connection: FrigateConnection) => connection.baseUrl.replace(/\/+$/, "");

async function login(connection: FrigateConnection): Promise<string | null> {
  if (!connection.username || !connection.password) return null;
  const response = await fetch(`${root(connection)}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: connection.username, password: connection.password }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const cookie = response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .filter(Boolean)
    .join("; ");
  if (!cookie) return null;
  cookies.set(cacheKey(connection), cookie);
  return cookie;
}

/** GET tới Frigate; gặp 401 thì đăng nhập lại một lần. Trả `null` khi lỗi mạng hoặc phản hồi không thành công */
export async function frigateGet<T>(
  connection: FrigateConnection,
  path: string,
  query: Record<string, string | number> = {},
): Promise<T | null> {
  const url = new URL(`${root(connection)}${path}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));
  const send = (cookie: string | null | undefined) =>
    fetch(url, {
      headers: cookie ? { Cookie: cookie } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  try {
    let response = await send(cookies.get(cacheKey(connection)) ?? (await login(connection)));
    if (response.status === 401) {
      cookies.delete(cacheKey(connection));
      response = await send(await login(connection));
    }
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Sự kiện "người" Frigate tự phát hiện của một camera từ thời điểm `after` (như `FrigateApiClient::events`) */
export function frigateEvents(connection: FrigateConnection, camera: string, after: Date) {
  return frigateGet<FrigateEvent[]>(connection, "/api/events", {
    camera,
    label: "person",
    after: Math.floor(after.getTime() / 1000),
    limit: 20,
  });
}
