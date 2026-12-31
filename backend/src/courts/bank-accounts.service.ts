import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { apiError } from "../common/errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const bankAccountBody = z.object({
  partnerId: z.string().uuid("Chọn đối tác."),
  /** Mã ngắn của ngân hàng, vd VCB */
  bankCode: z.string().trim().min(2, "Nhập mã ngân hàng.").max(20, "Tối đa 20 ký tự."),
  /** BIN do Napas cấp (6 số), dùng dựng mã VietQR */
  bankBin: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "BIN ngân hàng gồm 6 chữ số."),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{6,20}$/, "Số tài khoản gồm 6 đến 20 chữ số."),
  accountHolder: z.string().trim().min(2, "Nhập tên chủ tài khoản.").max(255, "Tối đa 255 ký tự."),
  note: z.string().trim().max(255, "Ghi chú tối đa 255 ký tự.").nullable().optional(),
  isActive: z.boolean().default(true),
});
export type BankAccountInput = z.infer<typeof bankAccountBody>;

/** Đối tác tự khai báo tài khoản nhận tiền: như `bankAccountBody` nhưng không chọn đối tác, luôn đang bật */
export const ownBankAccountBody = bankAccountBody.omit({ partnerId: true, isActive: true });
export type OwnBankAccountInput = z.infer<typeof ownBankAccountBody>;

type Row = Prisma.partner_sepay_accountsGetPayload<{
  include: { partners: { select: { name: true } } };
}>;

const INCLUDE = {
  partners: { select: { name: true } },
} satisfies Prisma.partner_sepay_accountsInclude;

/**
 * Tài khoản ngân hàng nhận tiền của đối tác (bảng `partner_sepay_accounts`). Sân của đối tác dùng tài khoản đang bật
 * này để dựng mã VietQR cho khách và đối chiếu tiền về qua webhook; đối tác chưa có thì sân không nhận chuyển khoản
 * (tài khoản nền tảng `PAYMENT_BANK_*` chỉ dùng thu phí gói đối tác).
 */
@Injectable()
export class BankAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(row: Row) {
    return {
      id: Number(row.id),
      partner: { id: row.partner_id, name: row.partners.name },
      bankCode: row.bank_code,
      bankBin: row.bank_bin,
      accountNumber: row.account_number,
      accountHolder: row.account_holder,
      note: row.note,
      isActive: row.is_active,
      updatedAt: (row.updated_at ?? row.created_at)?.toISOString() ?? null,
    };
  }

  async list() {
    const rows = await this.prisma.partner_sepay_accounts.findMany({
      include: INCLUDE,
      orderBy: [{ partner_id: "asc" }, { id: "asc" }],
      take: 500,
    });
    return rows
      .map((row) => this.toDto(row))
      .sort((a, b) => a.partner.name.localeCompare(b.partner.name, "vi") || a.id - b.id);
  }

  private async get(id: number) {
    const row = await this.prisma.partner_sepay_accounts.findUnique({
      where: { id: BigInt(id) },
      include: INCLUDE,
    });
    if (!row) throw apiError(404, "bank_account_not_found", "Không tìm thấy tài khoản ngân hàng.");
    return row;
  }

  private async check(input: BankAccountInput, selfId?: number) {
    const partner = await this.prisma.partners.findFirst({
      where: { id: input.partnerId, deleted_at: null },
      select: { id: true },
    });
    if (!partner) throw apiError(400, "partner_not_found", "Không tìm thấy đối tác.");
    const dup = await this.prisma.partner_sepay_accounts.findFirst({
      where: {
        account_number: input.accountNumber,
        ...(selfId !== undefined && { id: { not: BigInt(selfId) } }),
      },
      select: { id: true },
    });
    if (dup) {
      throw apiError(
        409,
        "bank_account_exists",
        "Số tài khoản này đã được khai báo cho một đối tác.",
      );
    }
    // Mỗi đối tác (chưa gắn chi nhánh) chỉ có một tài khoản nhận tiền: ràng buộc duy nhất của DB
    const own = await this.prisma.partner_sepay_accounts.findFirst({
      where: {
        partner_id: input.partnerId,
        branch_id: null,
        ...(selfId !== undefined && { id: { not: BigInt(selfId) } }),
      },
      select: { id: true },
    });
    if (own) {
      throw apiError(
        409,
        "partner_bank_account_exists",
        "Đối tác này đã có tài khoản nhận tiền. Hãy sửa tài khoản hiện có thay vì thêm mới.",
      );
    }
  }

  /** Lớp chặn cuối khi hai yêu cầu cùng lúc vượt qua bước kiểm tra: đổi lỗi ràng buộc của DB thành 409 */
  private asConflict(error: unknown): never {
    if ((error as { code?: string }).code === "P2002") {
      throw apiError(
        409,
        "partner_bank_account_exists",
        "Đối tác này đã có tài khoản nhận tiền hoặc số tài khoản đã được dùng.",
      );
    }
    throw error;
  }

  async create(userId: string, input: BankAccountInput) {
    await this.check(input);
    const now = new Date();
    const row = await this.prisma.partner_sepay_accounts
      .create({
        data: {
          partner_id: input.partnerId,
          provider: "bank",
          is_active: input.isActive,
          bank_code: input.bankCode,
          bank_bin: input.bankBin,
          account_number: input.accountNumber,
          account_holder: input.accountHolder,
          note: input.note || null,
          updated_by: userId,
          created_at: now,
          updated_at: now,
        },
        include: INCLUDE,
      })
      .catch((error: unknown) => this.asConflict(error));
    return this.toDto(row);
  }

  async update(userId: string, id: number, input: BankAccountInput) {
    await this.get(id);
    await this.check(input, id);
    const row = await this.prisma.partner_sepay_accounts
      .update({
        where: { id: BigInt(id) },
        data: {
          partner_id: input.partnerId,
          is_active: input.isActive,
          bank_code: input.bankCode,
          bank_bin: input.bankBin,
          account_number: input.accountNumber,
          account_holder: input.accountHolder,
          note: input.note || null,
          updated_by: userId,
          updated_at: new Date(),
        },
        include: INCLUDE,
      })
      .catch((error: unknown) => this.asConflict(error));
    return this.toDto(row);
  }

  /** Tài khoản đang bật của đối tác (dùng dựng VietQR cho sân của họ), chưa có thì null */
  async mine(partnerId: string | null) {
    const id = this.needPartner(partnerId);
    const row = await this.prisma.partner_sepay_accounts.findFirst({
      where: { partner_id: id, is_active: true },
      include: INCLUDE,
      orderBy: { id: "desc" },
    });
    return row ? this.toDto(row) : null;
  }

  private needPartner(partnerId: string | null) {
    if (!partnerId) throw apiError(403, "partner_required", "Tài khoản chưa thuộc đối tác nào.");
    return partnerId;
  }

  /**
   * Đối tác tự lưu tài khoản nhận tiền, không cần admin duyệt: sửa tài khoản đang bật nếu có, chưa có thì tạo mới. Mỗi đối
   * tác chỉ dùng một tài khoản đang bật tại một thời điểm.
   */
  async saveMine(userId: string, partnerId: string | null, input: OwnBankAccountInput) {
    const full: BankAccountInput = {
      ...input,
      partnerId: this.needPartner(partnerId),
      isActive: true,
    };
    const current = await this.prisma.partner_sepay_accounts.findFirst({
      where: { partner_id: full.partnerId, is_active: true },
      select: { id: true },
      orderBy: { id: "desc" },
    });
    return current ? this.update(userId, Number(current.id), full) : this.create(userId, full);
  }

  async remove(id: number) {
    await this.get(id);
    try {
      await this.prisma.partner_sepay_accounts.delete({ where: { id: BigInt(id) } });
    } catch {
      // Còn liên kết thanh toán cũ trỏ tới tài khoản này
      throw apiError(
        409,
        "bank_account_in_use",
        "Tài khoản đã có giao dịch liên kết, hãy tắt thay vì xoá.",
      );
    }
    return { id };
  }
}
