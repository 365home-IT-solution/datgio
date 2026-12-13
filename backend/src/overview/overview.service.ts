import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export type CustomerHit = { id: string; name: string; phone: string };

@Injectable()
export class OverviewService {
  constructor(private readonly prisma: PrismaService) {}

  /** Tìm thành viên theo tên hoặc số điện thoại để điền nhanh vào đơn */
  async findCustomers(q: string): Promise<CustomerHit[]> {
    const rows = await this.prisma.customers.findMany({
      where: {
        deleted_at: null,
        OR: [{ full_name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }],
      },
      orderBy: { created_at: "desc" },
      take: 8,
      select: { id: true, full_name: true, phone: true },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.full_name?.trim() || row.phone,
      phone: row.phone,
    }));
  }
}
