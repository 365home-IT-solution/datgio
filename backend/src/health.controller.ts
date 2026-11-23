import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthCheck, HealthCheckService, PrismaHealthIndicator } from "@nestjs/terminus";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "./common/access.js";
import { PrismaService } from "./prisma/prisma.service.js";

/** Kiểm tra sống cho Docker / giám sát: server chạy và kết nối được database */
@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @SkipThrottle()
  @Get()
  @HealthCheck()
  @ApiOperation({ summary: "Trạng thái server và database" })
  check() {
    return this.health.check([
      () => this.prismaHealth.pingCheck("database", this.prisma, { timeout: 1500 }),
    ]);
  }
}
