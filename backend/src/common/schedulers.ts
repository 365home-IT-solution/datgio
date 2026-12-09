/**
 * Các tác vụ nền chạy bằng bộ hẹn giờ ngay trong API (vòng đời đơn, thông báo hẹn giờ, gói đối tác, camera) và chỉ có
 * khoá trong từng tiến trình. Chạy nhiều bản API thì đặt `RUN_SCHEDULERS=false` ở mọi bản trừ một bản, để mỗi tác vụ
 * chạy đúng một lần (không gửi nhắc nhở hay thông báo hai lần). Không đặt thì bật.
 */
export const schedulersEnabled = (): boolean =>
  (process.env.RUN_SCHEDULERS ?? "true").trim().toLowerCase() !== "false";
