import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/access.js";
import { IntegrationSettingsService } from "./integration-settings.service.js";

/** Khoá cấu hình chung được phép công khai (không có khoá bí mật) */
const PUBLIC_KEYS = [
  "BRAND_NAME",
  "BRAND_LOGO",
  "BRAND_LOGO_LIGHT",
  "BRAND_LOGO_HEIGHT",
  "SITE_FAVICON",
  "SITE_PRIMARY_COLOR",
  "SITE_ACTIVE",
  "POPUP_ENABLED",
  "POPUP_TITLE",
  "POPUP_BUTTON_TEXT",
  "POPUP_BUTTON_URL",
  "POPUP_BUTTON_TARGET",
  "POPUP_DISPLAY_MODE",
  "POPUP_DELAY_SECONDS",
  "POPUP_SCROLL_PERCENT",
  "POPUP_FREQUENCY",
  "SEO_TITLE",
  "SEO_DESCRIPTION",
  "SEO_KEYWORDS",
  "SEO_CANONICAL",
  "SEO_ROBOTS",
  "SEO_AUTHOR",
  "OG_TYPE",
  "OG_TITLE",
  "OG_DESCRIPTION",
  "OG_IMAGE",
  "OG_LOCALE",
  "TWITTER_CARD",
  "TWITTER_TITLE",
  "TWITTER_DESCRIPTION",
  "TWITTER_IMAGE",
  "TWITTER_SITE",
  "TWITTER_CREATOR",
  "GA_ENABLED",
  "GA_ID",
  "GTM_ENABLED",
  "GTM_ID",
  "GOOGLE_SITE_VERIFICATION",
  "CARTO_BASEMAPS_KEY",
  "SCRIPT_HEADER",
  "SCRIPT_BODY_TOP",
  "SCRIPT_BODY_BOTTOM",
] as const;

/** Cấu hình chung của website và app: thương hiệu, SEO mặc định, mã theo dõi và mã nhúng */
@ApiTags("public")
@Public()
@Controller("public/site-config")
export class SiteConfigController {
  constructor(private readonly settings: IntegrationSettingsService) {}

  @Get()
  @ApiOperation({ summary: "Cấu hình chung: khoá nào chưa nhập thì trả null" })
  get() {
    return Object.fromEntries(PUBLIC_KEYS.map((key) => [key, this.settings.get(key) ?? null]));
  }
}
