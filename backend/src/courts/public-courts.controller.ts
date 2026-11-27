import { Controller, Get, Param } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Kinds, Public } from "../common/access.js";
import { PublicCourtsService } from "./public-courts.service.js";

/** API công khai cho các trang của cây trang website (không cần đăng nhập, chỉ đọc) */
@ApiTags("public")
@Public()
@Controller("public")
export class PublicCourtsController {
  constructor(private readonly service: PublicCourtsService) {}

  @Get("areas")
  @ApiOperation({ summary: "Khu vực (tỉnh/thành, phường/xã) có sân đang hiển thị" })
  areas() {
    return this.service.areas();
  }

  @Get("areas/:slug")
  @ApiOperation({ summary: "Một khu vực theo slug kèm các sân của khu vực" })
  area(@Param("slug") slug: string) {
    return this.service.area(slug);
  }

  @Get("courts/:slug")
  @ApiOperation({ summary: "Chi tiết sân theo slug: ảnh, bảng giá, tiện ích, dịch vụ" })
  court(@Param("slug") slug: string) {
    return this.service.court(slug);
  }

  @Get("pricing")
  @ApiOperation({ summary: "Bảng giá của các sân đang hiển thị" })
  pricing() {
    return this.service.pricing();
  }

  @Get("contact")
  @ApiOperation({ summary: "Kênh liên hệ công khai: điện thoại, Zalo, Messenger" })
  contact() {
    return this.service.contact();
  }

  @Get("promotions")
  @ApiOperation({ summary: "Mã khuyến mãi công khai đang chạy" })
  promotions() {
    return this.service.promotions();
  }
}

/** Khuyến mãi cho admin (chỉ đọc): xem mã nào đang hiện ở trang /khuyen-mai/ của khách */
@ApiTags("admin")
@ApiBearerAuth()
@Kinds("admin")
@Controller("admin/promotions")
export class AdminPromotionsController {
  constructor(private readonly service: PublicCourtsService) {}

  @Get()
  @ApiOperation({ summary: "Danh sách mã khuyến mãi và trạng thái hiển thị với khách" })
  list() {
    return this.service.adminPromotions();
  }
}
