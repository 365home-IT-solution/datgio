import { Injectable } from "@nestjs/common";
import { filter, finalize, interval, map, merge, type Observable, Subject } from "rxjs";
import { apiError } from "../common/errors.js";

/** Kiểu tin gửi cho trình duyệt: `changed` là lưới giờ có thay đổi, `ping` giữ kết nối khỏi bị proxy cắt */
export type CourtEvent = { type: "changed" | "ping"; data: { courtId: number | null } };

const PING_MS = 25_000;
/** Số kết nối mở cùng lúc tối đa của một địa chỉ IP (mỗi tab đang xem lưới giờ là một kết nối) */
const MAX_PER_IP = 20;

/**
 * Tin thời gian thực của lưới giờ đặt sân (như Reverb của 365sport, nhưng dùng Server-Sent Events nên không cần dịch vụ
 * riêng): mỗi khi đơn đặt sân được tạo, huỷ, đổi hoặc thu tiền, mọi trang đang mở lưới giờ của sân đó nhận tin và tự tải lại
 * ô trống. Tin chỉ nói "có thay đổi", không mang dữ liệu đơn nên công khai được. Chạy trong bộ nhớ một tiến trình API; chạy
 * nhiều tiến trình thì cần kênh chung (Redis).
 */
@Injectable()
export class CourtEventsService {
  private readonly bus = new Subject<number | null>();
  private readonly open = new Map<string, number>();

  /** Báo lưới giờ của một sân (hoặc mọi sân khi `null`) đã đổi */
  changed(courtId: number | null = null) {
    this.bus.next(courtId);
  }

  stream(courtId: number | null, ip: string): Observable<CourtEvent> {
    const count = this.open.get(ip) ?? 0;
    if (count >= MAX_PER_IP) {
      throw apiError(429, "too_many_streams", "Đang mở quá nhiều kết nối. Vui lòng đóng bớt tab.");
    }
    this.open.set(ip, count + 1);
    const changes = this.bus.pipe(
      filter((id) => id === null || courtId === null || id === courtId),
      map((id): CourtEvent => ({ type: "changed", data: { courtId: id } })),
    );
    const pings = interval(PING_MS).pipe(
      map((): CourtEvent => ({ type: "ping", data: { courtId: null } })),
    );
    return merge(changes, pings).pipe(
      finalize(() => {
        const left = (this.open.get(ip) ?? 1) - 1;
        if (left <= 0) this.open.delete(ip);
        else this.open.set(ip, left);
      }),
    );
  }
}
