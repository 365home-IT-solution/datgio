import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { apiError } from "../common/errors.js";
import type { Env } from "../config/env.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { storageDirsOf } from "./media.constants.js";

/** Giấy tờ khách (CCCD): giữ nguyên ảnh, tối đa 8 MB */
const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;
/** Tệp hoá đơn (pdf, xml, ảnh): tối đa 10 MB như 365sport */
const MAX_INVOICE_BYTES = 10 * 1024 * 1024;

const TYPES = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
} as const;

/** `cccd/2026/11/<uuid>.jpg`: đường dẫn tương đối dưới thư mục `private/` */
export const CCCD_PATH =
  /^((cccd|proof)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp)|invoice\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf|xml)|form\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf|xlsx|xls|docx|doc))$/;

/** Nhận dạng định dạng bằng chữ ký đầu file (không tin mime / đuôi file do trình duyệt gửi) */
function sniff(buffer: Buffer): keyof typeof TYPES | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP")
    return "webp";
  return null;
}

/**
 * Tệp riêng tư (giấy tờ tuỳ thân): lưu ở `MEDIA_ROOT/private/`, không có URL công khai. Chỉ đọc lại qua
 * API của admin (`GET /media/private?path=`) và luôn kèm `Cache-Control: private, no-store`.
 */
@Injectable()
export class PrivateFilesService {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Chủ sân và nhân viên đối tác chỉ xem được biên lai chuyển khoản của đơn thuộc sân của mình (nhân viên còn bị giới hạn
   * theo cơ sở được gán). Tệp khác (CCCD, hoá đơn, biểu mẫu) và biên lai của đối tác khác trả 404 như không tồn tại.
   */
  async assertPartnerProof(
    path: string,
    user: { id: string; partnerId: string | null; roles: string[] },
  ) {
    const denied = () => apiError(404, "not_found", "Không tìm thấy tệp.");
    if (!path.startsWith("proof/") || !user.partnerId) throw denied();
    const courts = await this.prisma.courts.findMany({
      where: { partner_id: user.partnerId },
      select: { id: true },
    });
    let ids = courts.map((court) => court.id);
    if (user.roles.some((name) => name.startsWith("p:"))) {
      const access = await this.prisma.staff_court_access.findMany({
        where: { user_id: user.id },
        select: { court_id: true },
      });
      if (access.length > 0) {
        const allowed = new Set(access.map((row) => row.court_id));
        ids = ids.filter((id) => allowed.has(id));
      }
    }
    const booking = await this.prisma.court_bookings.findFirst({
      where: { payment_proof: path, court_id: { in: ids } },
      select: { id: true },
    });
    if (!booking) throw denied();
  }

  private get root() {
    return storageDirsOf(this.config).private;
  }

  /** Đường dẫn tuyệt đối, đảm bảo nằm trong thư mục private (chống `../`) */
  private resolvePath(path: string): string {
    if (!CCCD_PATH.test(path)) throw apiError(400, "invalid_path", "Đường dẫn tệp không hợp lệ.");
    const full = resolve(this.root, path);
    if (!full.startsWith(this.root + sep)) {
      throw apiError(400, "invalid_path", "Đường dẫn tệp không hợp lệ.");
    }
    return full;
  }

  async saveCccd(file: { buffer: Buffer; size: number } | undefined): Promise<{ path: string }> {
    return this.save("cccd", file, "Vui lòng chọn ảnh CCCD.");
  }

  /** Ảnh biên lai chuyển khoản của khách (riêng tư như CCCD) */
  async saveProof(file: { buffer: Buffer; size: number } | undefined): Promise<{ path: string }> {
    return this.save("proof", file, "Vui lòng chọn ảnh biên lai.");
  }

  /**
   * Tệp đính kèm biểu mẫu liên hệ của khách: PDF, ảnh, Excel (xlsx, xls), Word (docx, doc), tối đa 10 MB. Nhận dạng bằng
   * chữ ký đầu tệp; xlsx và docx đều là gói zip nên đuôi tên tệp (đã giới hạn) quyết định loại.
   */
  async saveAttachment(
    file: { buffer: Buffer; size: number; originalname?: string } | undefined,
  ): Promise<{ path: string; name: string }> {
    if (!file?.buffer?.length) throw apiError(400, "file_required", "Vui lòng chọn tệp đính kèm.");
    if (file.size > MAX_INVOICE_BYTES) {
      throw apiError(413, "file_too_large", "Tệp quá lớn, tối đa 10 MB.");
    }
    const name = (file.originalname ?? "tep").replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
    const wanted = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
    const image = sniff(file.buffer);
    const head = file.buffer.subarray(0, 8);
    const isPdf = file.buffer.subarray(0, 5).toString("latin1") === "%PDF-";
    const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
    const isOle = head.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
    const ext = image
      ? TYPES[image].ext
      : isPdf
        ? "pdf"
        : isZip && (wanted === "xlsx" || wanted === "docx")
          ? wanted
          : isOle && (wanted === "xls" || wanted === "doc")
            ? wanted
            : null;
    if (!ext) {
      throw apiError(
        415,
        "unsupported_file",
        "Chỉ nhận tệp PDF, ảnh (JPG, PNG, WebP), Excel (xlsx, xls) hoặc Word (docx, doc).",
      );
    }
    const now = new Date();
    const path = `form/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
    const full = this.resolvePath(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, file.buffer, { mode: 0o600 });
    return { path, name };
  }

  /** Tệp hoá đơn VAT đã xuất: PDF, XML hoặc ảnh JPG, PNG, WebP, tối đa 10 MB */
  async saveInvoice(file: { buffer: Buffer; size: number } | undefined): Promise<{ path: string }> {
    if (!file?.buffer?.length) throw apiError(400, "file_required", "Vui lòng chọn tệp hoá đơn.");
    if (file.size > MAX_INVOICE_BYTES) {
      throw apiError(413, "file_too_large", "Tệp quá lớn, tối đa 10 MB.");
    }
    const head = file.buffer
      .subarray(0, 512)
      .toString("latin1")
      .replace(/^\ufeff/, "")
      .trimStart();
    const format =
      sniff(file.buffer) ??
      (file.buffer.subarray(0, 5).toString("latin1") === "%PDF-"
        ? "pdf"
        : /^<\?xml[\s>]|^<[A-Za-z]/.test(head) && !/^<(!doctype\s+html|html|script|svg)/i.test(head)
          ? "xml"
          : null);
    if (!format) {
      throw apiError(415, "unsupported_file", "Chỉ nhận tệp PDF, XML hoặc ảnh JPG, PNG, WebP.");
    }
    const ext = format === "pdf" || format === "xml" ? format : TYPES[format].ext;
    const now = new Date();
    const path = `invoice/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
    const full = this.resolvePath(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, file.buffer, { mode: 0o600 });
    return { path };
  }

  private async save(
    kind: "cccd" | "proof",
    file: { buffer: Buffer; size: number } | undefined,
    missing: string,
  ): Promise<{ path: string }> {
    if (!file?.buffer?.length) throw apiError(400, "file_required", missing);
    if (file.size > MAX_DOCUMENT_BYTES) {
      throw apiError(413, "file_too_large", "Ảnh quá lớn, tối đa 8 MB.");
    }
    const format = sniff(file.buffer);
    if (!format) throw apiError(415, "unsupported_image", "Chỉ nhận ảnh JPG, PNG hoặc WebP.");

    const now = new Date();
    const path = `${kind}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${TYPES[format].ext}`;
    const full = this.resolvePath(path);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, file.buffer, { mode: 0o600 });
    return { path };
  }

  /** Báo lỗi 400 nếu đường dẫn sai dạng hoặc tệp không tồn tại (dùng khi gắn tệp vào đơn) */
  async assertExists(path: string): Promise<void> {
    const full = this.resolvePath(path);
    await access(full).catch(() => {
      throw apiError(400, "file_not_found", "Ảnh chưa tải lên hoặc đã bị xoá.");
    });
  }

  async read(path: string): Promise<{ buffer: Buffer; mime: string }> {
    const full = this.resolvePath(path);
    const buffer = await readFile(full).catch(() => {
      throw apiError(404, "file_not_found", "Không tìm thấy ảnh.");
    });
    const ext = path.slice(path.lastIndexOf(".") + 1);
    const mime =
      ext === "pdf"
        ? "application/pdf"
        : ext === "xml"
          ? "application/xml"
          : ext === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : ext === "xls"
              ? "application/vnd.ms-excel"
              : ext === "docx"
                ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                : ext === "doc"
                  ? "application/msword"
                  : (Object.values(TYPES).find((type) => type.ext === ext)?.mime ??
                    "application/octet-stream");
    return { buffer, mime };
  }
}
