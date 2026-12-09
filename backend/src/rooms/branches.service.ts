import { Injectable } from "@nestjs/common";
import { apiError } from "../common/errors.js";
import type { branches } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { num, slugify, textToTime, timeToText } from "./values.js";

export type BranchDto = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  lodgingType: string | null;
  managerName: string | null;
  checkinTime: string | null;
  checkoutTime: string | null;
  /** Tỉnh/Thành phố và Phường/Xã hiện hành (mã theo provinces.open-api.vn v2), tên chụp lại lúc chọn */
  provinceCode: number | null;
  provinceName: string | null;
  wardCode: number | null;
  wardName: string | null;
  /** Số nhà, tên đường */
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  policy: string | null;
  isActive: boolean;
  roomCount: number;
  updatedAt: string | null;
};

export type BranchInput = {
  name: string;
  description: string | null;
  lodgingType: string | null;
  managerName: string | null;
  checkinTime: string | null;
  checkoutTime: string | null;
  provinceCode?: number | null;
  provinceName?: string | null;
  wardCode?: number | null;
  wardName?: string | null;
  address?: string | null;
  latitude: number | null;
  longitude: number | null;
  policy: string | null;
  isActive: boolean;
};

/** Tên và mã của tỉnh / phường đi cùng nhau; có phường thì phải có tỉnh */
type Location = {
  provinceCode: number | null;
  provinceName: string | null;
  wardCode: number | null;
  wardName: string | null;
};

function assertLocation(location: Location) {
  const { provinceCode, provinceName, wardCode, wardName } = location;
  if ((provinceCode === null) !== (provinceName === null)) {
    throw apiError(400, "location_invalid", "Tỉnh/Thành phố cần có cả mã và tên.");
  }
  if ((wardCode === null) !== (wardName === null)) {
    throw apiError(400, "location_invalid", "Phường/Xã cần có cả mã và tên.");
  }
  if (wardCode !== null && provinceCode === null) {
    throw apiError(400, "location_invalid", "Chọn Tỉnh/Thành phố trước khi chọn Phường/Xã.");
  }
}

const toBranch = (row: branches, roomCount = 0): BranchDto => ({
  id: Number(row.id),
  name: row.name,
  slug: row.slug,
  description: row.description,
  lodgingType: row.lodging_type,
  managerName: row.operation_manager_name,
  checkinTime: timeToText(row.checkin_time),
  checkoutTime: timeToText(row.checkout_time),
  provinceCode: row.province_code,
  provinceName: row.province_name,
  wardCode: row.ward_code,
  wardName: row.ward_name,
  address: row.address,
  latitude: num(row.latitude),
  longitude: num(row.longitude),
  policy: row.default_policy,
  isActive: row.is_active,
  roomCount,
  updatedAt: row.updated_at?.toISOString() ?? null,
});

const toData = (input: Partial<BranchInput>) => ({
  name: input.name,
  description: input.description,
  lodging_type: input.lodgingType,
  operation_manager_name: input.managerName,
  checkin_time: textToTime(input.checkinTime),
  checkout_time: textToTime(input.checkoutTime),
  province_code: input.provinceCode,
  province_name: input.provinceName,
  ward_code: input.wardCode,
  ward_name: input.wardName,
  address: input.address,
  latitude: input.latitude,
  longitude: input.longitude,
  default_policy: input.policy,
  is_active: input.isActive,
});

/** Chi nhánh / cơ sở chứa phòng (`branches`, chưa xoá) */
@Injectable()
export class BranchesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<BranchDto[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.branches.findMany({
        where: { deleted_at: null },
        orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      }),
      this.prisma.rooms.groupBy({
        by: ["branch_id"],
        where: { deleted_at: null },
        _count: { _all: true },
      }),
    ]);
    const countOf = new Map(counts.map((c) => [c.branch_id, c._count._all]));
    return rows.map((row) => toBranch(row, countOf.get(row.id) ?? 0));
  }

  private async find(id: number) {
    const row = await this.prisma.branches.findFirst({
      where: { id: BigInt(id), deleted_at: null },
    });
    if (!row) throw apiError(404, "branch_not_found", "Không tìm thấy chi nhánh.");
    return row;
  }

  async get(id: number): Promise<BranchDto> {
    const row = await this.find(id);
    const roomCount = await this.prisma.rooms.count({
      where: { branch_id: row.id, deleted_at: null },
    });
    return toBranch(row, roomCount);
  }

  private async uniqueSlug(name: string) {
    const base = slugify(name) || "chi-nhanh";
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await this.prisma.branches.findUnique({ where: { slug } }))) return slug;
    }
  }

  async create(input: BranchInput): Promise<BranchDto> {
    assertLocation({
      provinceCode: input.provinceCode ?? null,
      provinceName: input.provinceName ?? null,
      wardCode: input.wardCode ?? null,
      wardName: input.wardName ?? null,
    });
    const now = new Date();
    const row = await this.prisma.branches.create({
      data: {
        ...toData(input),
        name: input.name,
        slug: await this.uniqueSlug(input.name),
        created_at: now,
        updated_at: now,
      },
    });
    return toBranch(row);
  }

  async update(id: number, input: Partial<BranchInput>): Promise<BranchDto> {
    const current = await this.find(id);
    const patch = { ...input };
    // Đổi tỉnh mà không gửi phường thì phường cũ (thuộc tỉnh khác) không còn đúng: xoá
    if (
      patch.provinceCode !== undefined &&
      patch.provinceCode !== current.province_code &&
      patch.wardCode === undefined
    ) {
      patch.wardCode = null;
      patch.wardName = null;
    }
    assertLocation({
      provinceCode: patch.provinceCode !== undefined ? patch.provinceCode : current.province_code,
      provinceName: patch.provinceName !== undefined ? patch.provinceName : current.province_name,
      wardCode: patch.wardCode !== undefined ? patch.wardCode : current.ward_code,
      wardName: patch.wardName !== undefined ? patch.wardName : current.ward_name,
    });
    await this.prisma.branches.update({
      where: { id: current.id },
      // Không đổi slug khi đổi tên: slug nằm trong URL công khai
      data: { ...toData(patch), updated_at: new Date() },
    });
    return this.get(id);
  }
}
