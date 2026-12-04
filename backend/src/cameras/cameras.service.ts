import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { z } from "zod";
import type { AuthUser } from "../common/access.js";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { zId, zPage } from "../rooms/values.js";
import { decryptSecret, encryptSecret } from "./camera-secret.js";
import { type FrigateConnection, frigateGet } from "./frigate-client.js";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ có dạng HH:mm.");
const text = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự.`);

export const cameraBody = z
  .object({
    courtId: zId,
    name: text(255).min(1, "Nhập tên camera."),
    streamKey: text(255).min(1, "Nhập tên nguồn (go2rtc)."),
    frigateCameraName: text(255).nullish(),
    /** Bỏ trống khi sửa = giữ nguyên; chuỗi rỗng = xoá */
    rtspUrl: z.string().trim().max(1000).optional(),
    note: text(500).nullish(),
    isActive: z.boolean().default(true),
    alertEnabled: z.boolean().default(false),
    alertStart: hhmm.nullish(),
    alertEnd: hhmm.nullish(),
  })
  .refine((body) => !body.alertEnabled || (body.alertStart && body.alertEnd), {
    path: ["alertStart"],
    message: "Bật cảnh báo thì phải nhập giờ bắt đầu và kết thúc.",
  });

export const settingsBody = z.object({
  baseUrl: z
    .url({ protocol: /^https?$/, message: "Địa chỉ phải bắt đầu bằng http hoặc https." })
    .max(255)
    .nullable(),
  username: text(255).nullish(),
  /** Bỏ trống = giữ mật khẩu cũ; chuỗi rỗng = xoá */
  password: z.string().max(255).optional(),
});

export const alertsQuery = zPage.extend({
  status: z.enum(["open", "acknowledged", "all"]).default("open"),
  cameraId: zId.optional(),
});

export const acknowledgeBody = z.object({ note: text(500).nullish() });

const toMinute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
const toHhmm = (minute: number | null) =>
  minute === null
    ? null
    : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

type CameraRow = Prisma.court_camerasGetPayload<object>;

/**
 * Camera an ninh của sân (như `CameraResource`, `CameraAlertResource`, `ManageCamera` của 365sport). Frigate/go2rtc do
 * đối tác tự vận hành: ở đây chỉ lưu kết nối, danh sách camera theo sân và các cảnh báo người lạ ngoài giờ mở cửa.
 */
@Injectable()
export class CamerasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get secret() {
    return this.config.get("JWT_SECRET", { infer: true });
  }

  private async dto(rows: CameraRow[]) {
    const courts = await this.prisma.courts.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.court_id))] } },
      select: { id: true, name: true },
    });
    const names = new Map(courts.map((court) => [court.id, court.name]));
    return rows.map((row) => ({
      id: Number(row.id),
      courtId: Number(row.court_id),
      courtName: names.get(row.court_id) ?? "",
      name: row.name,
      streamKey: row.stream_key,
      frigateCameraName: row.frigate_camera_name,
      /** Không trả địa chỉ RTSP (có mật khẩu camera), chỉ cho biết đã khai báo hay chưa */
      hasRtsp: Boolean(row.rtsp_url),
      note: row.note,
      isActive: row.is_active,
      alertEnabled: row.alert_enabled,
      alertStart: toHhmm(row.alert_start_minute),
      alertEnd: toHhmm(row.alert_end_minute),
      lastCheckedAt: row.alert_last_checked_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
    }));
  }

  async list(courtId?: number) {
    const rows = await this.prisma.court_cameras.findMany({
      where: courtId ? { court_id: BigInt(courtId) } : {},
      orderBy: [{ court_id: "asc" }, { name: "asc" }],
    });
    return { items: await this.dto(rows) };
  }

  private async assertCourt(courtId: number) {
    const court = await this.prisma.courts.findFirst({
      where: { id: BigInt(courtId), deleted_at: null },
      select: { id: true },
    });
    if (!court) throw apiError(422, "court_not_found", "Không tìm thấy sân đã chọn.");
  }

  private data(body: z.infer<typeof cameraBody>) {
    return {
      court_id: BigInt(body.courtId),
      name: body.name,
      stream_key: body.streamKey,
      frigate_camera_name: body.frigateCameraName || null,
      note: body.note || null,
      is_active: body.isActive,
      alert_enabled: body.alertEnabled,
      alert_start_minute: body.alertStart ? toMinute(body.alertStart) : null,
      alert_end_minute: body.alertEnd ? toMinute(body.alertEnd) : null,
      updated_at: new Date(),
    };
  }

  private duplicate(error: unknown): never {
    if ((error as { code?: string }).code === "P2002") {
      throw apiError(422, "camera_duplicate", "Sân này đã có camera dùng tên nguồn đó.");
    }
    throw error;
  }

  async create(body: z.infer<typeof cameraBody>) {
    await this.assertCourt(body.courtId);
    const row = await this.prisma.court_cameras
      .create({
        data: {
          ...this.data(body),
          rtsp_url: body.rtspUrl ? encryptSecret(body.rtspUrl, this.secret) : null,
        },
      })
      .catch((error: unknown) => this.duplicate(error));
    return (await this.dto([row]))[0];
  }

  async update(id: number, body: z.infer<typeof cameraBody>) {
    await this.assertCourt(body.courtId);
    const exists = await this.prisma.court_cameras.count({ where: { id: BigInt(id) } });
    if (!exists) throw apiError(404, "camera_not_found", "Không tìm thấy camera.");
    const row = await this.prisma.court_cameras
      .update({
        where: { id: BigInt(id) },
        data: {
          ...this.data(body),
          ...(body.rtspUrl !== undefined && {
            rtsp_url: body.rtspUrl ? encryptSecret(body.rtspUrl, this.secret) : null,
          }),
        },
      })
      .catch((error: unknown) => this.duplicate(error));
    return (await this.dto([row]))[0];
  }

  async remove(id: number) {
    const done = await this.prisma.court_cameras.deleteMany({ where: { id: BigInt(id) } });
    if (done.count === 0) throw apiError(404, "camera_not_found", "Không tìm thấy camera.");
    return { id };
  }

  /** Cấu hình kết nối; mật khẩu không bao giờ trả ra, chỉ cho biết đã đặt hay chưa */
  async settings() {
    const row = await this.prisma.court_camera_settings.findUnique({ where: { id: 1 } });
    return {
      baseUrl: row?.base_url ?? null,
      username: decryptSecret(row?.username ?? null, this.secret),
      hasPassword: Boolean(row?.password),
    };
  }

  async saveSettings(body: z.infer<typeof settingsBody>) {
    const username = body.username ? encryptSecret(body.username, this.secret) : null;
    const password =
      body.password === undefined
        ? undefined
        : body.password
          ? encryptSecret(body.password, this.secret)
          : null;
    const now = new Date();
    await this.prisma.court_camera_settings.upsert({
      where: { id: 1 },
      create: { id: 1, base_url: body.baseUrl, username, password: password ?? null },
      update: {
        base_url: body.baseUrl,
        username,
        updated_at: now,
        ...(password !== undefined && { password }),
      },
    });
    return this.settings();
  }

  /** Kết nối đã giải mã, hoặc `null` khi chưa cấu hình địa chỉ máy chủ */
  async connection(): Promise<FrigateConnection | null> {
    const row = await this.prisma.court_camera_settings.findUnique({ where: { id: 1 } });
    if (!row?.base_url) return null;
    return {
      baseUrl: row.base_url,
      username: decryptSecret(row.username, this.secret),
      password: decryptSecret(row.password, this.secret),
    };
  }

  /** Thử kết nối tới Frigate (đọc phiên bản) để biết địa chỉ và tài khoản đã đúng chưa */
  async test() {
    const connection = await this.connection();
    if (!connection) throw apiError(422, "camera_not_configured", "Chưa cấu hình máy chủ Frigate.");
    const version = await frigateGet<string>(connection, "/api/version");
    if (version === null) {
      throw apiError(
        502,
        "camera_unreachable",
        "Không kết nối được máy chủ Frigate. Kiểm tra địa chỉ và tài khoản.",
      );
    }
    return { ok: true as const, version: String(version) };
  }

  async alerts(query: z.infer<typeof alertsQuery>) {
    const where: Prisma.court_camera_alertsWhereInput = {
      ...(query.cameraId && { camera_id: BigInt(query.cameraId) }),
      ...(query.status === "open" && { acknowledged_at: null }),
      ...(query.status === "acknowledged" && { acknowledged_at: { not: null } }),
    };
    const [rows, total, open] = await Promise.all([
      this.prisma.court_camera_alerts.findMany({
        where,
        orderBy: { detected_at: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.court_camera_alerts.count({ where }),
      this.prisma.court_camera_alerts.count({ where: { acknowledged_at: null } }),
    ]);
    const cameras = await this.prisma.court_cameras.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.camera_id))] } },
    });
    const courts = await this.dto(cameras);
    const byId = new Map(courts.map((camera) => [camera.id, camera]));
    return {
      items: rows.map((row) => {
        const camera = byId.get(Number(row.camera_id));
        return {
          id: Number(row.id),
          cameraId: Number(row.camera_id),
          cameraName: camera?.name ?? "",
          courtName: camera?.courtName ?? "",
          label: row.label,
          detectedAt: row.detected_at.toISOString(),
          acknowledgedBy: row.acknowledged_by,
          acknowledgedAt: row.acknowledged_at?.toISOString() ?? null,
          note: row.note,
        };
      }),
      total,
      page: query.page,
      limit: query.limit,
      open,
    };
  }

  /** Nhân viên xác nhận đã kiểm tra cảnh báo; đã xác nhận rồi thì giữ người xác nhận đầu tiên */
  async acknowledge(user: AuthUser, id: number, note?: string | null) {
    const now = new Date();
    const done = await this.prisma.court_camera_alerts.updateMany({
      where: { id: BigInt(id), acknowledged_at: null },
      data: { acknowledged_by: user.id, acknowledged_at: now, note: note || null },
    });
    if (done.count === 0) {
      const exists = await this.prisma.court_camera_alerts.count({ where: { id: BigInt(id) } });
      if (!exists) throw apiError(404, "alert_not_found", "Không tìm thấy cảnh báo.");
    }
    return { id, acknowledged: true as const };
  }
}
