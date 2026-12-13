import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "../generated/prisma/client.js";

/**
 * Phạm vi dữ liệu của request admin hiện tại. Middleware tạo ô lưu cho mỗi request, `CourtScopeGuard` điền sau khi biết
 * tài khoản; service chỉ việc đọc, không cần truyền thêm tham số. Ngoài request (việc nền) hay tài khoản toàn quyền thì
 * không có giới hạn.
 */
export type CourtScope = {
  /** Cơ sở được phép; null là mọi cơ sở */
  courtIds: bigint[] | null;
  /** Id nhân viên khi chỉ được xem đơn do chính mình tạo */
  ownOnly: string | null;
  /** Đối tác của tài khoản đối tác (dữ liệu riêng theo đối tác như kho lọc theo mã này); null với admin và nhân viên */
  partnerId?: string | null;
};

export const courtScopeStorage = new AsyncLocalStorage<CourtScope>();

const store = () => courtScopeStorage.getStore();

/** Có đang giới hạn theo cơ sở hoặc theo người tạo không */
export const isScoped = () => {
  const scope = store();
  return Boolean(scope && (scope.courtIds !== null || scope.ownOnly !== null));
};

/** Bộ lọc `court_bookings` theo phạm vi (rỗng khi không giới hạn) */
export function bookingScope(): Prisma.court_bookingsWhereInput {
  const scope = store();
  if (!scope) return {};
  return {
    ...(scope.courtIds !== null && { court_id: { in: scope.courtIds } }),
    ...(scope.ownOnly !== null && { created_by: scope.ownOnly }),
  };
}

/** Bộ lọc `courts` theo phạm vi cơ sở */
export function courtScope(): Prisma.courtsWhereInput {
  const scope = store();
  return scope && scope.courtIds !== null ? { id: { in: scope.courtIds } } : {};
}

/** Cơ sở được phép, null là tất cả */
export const allowedCourtIds = (): bigint[] | null => store()?.courtIds ?? null;

export const setCourtScope = (next: CourtScope) => {
  const scope = store();
  if (scope) {
    scope.courtIds = next.courtIds;
    scope.ownOnly = next.ownOnly;
    scope.partnerId = next.partnerId ?? null;
  }
};

/** Phạm vi hiện tại (cho truy vấn SQL thô) */
/** Mã đối tác đang bị giới hạn, null là không giới hạn theo đối tác */
export const scopedPartnerId = (): string | null => store()?.partnerId ?? null;

export const currentScope = (): CourtScope => store() ?? { courtIds: null, ownOnly: null };
