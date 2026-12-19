import { createDb } from "../db";
import { menus, settings, type MenuItem } from "../db/schema";
import {
  DEFAULT_SITE_CONFIG,
  DEFAULT_THEME,
  type PublicMenuItem,
  type SiteConfig,
} from "../../shared/config";

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mediaUrlOrNull(key: unknown): string | null {
  if (typeof key !== "string" || !key.trim()) return null;
  if (key.startsWith("http://") || key.startsWith("https://") || key.startsWith("/")) {
    return key;
  }
  return `/media/${key}`;
}

function normalizeMenu(rawItems: MenuItem[]): PublicMenuItem[] {
  return rawItems
    .map((item) => ({
      label: item.label,
      url: item.url ?? "/",
      sortOrder: item.sort_order ?? 0,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function loadPublicSiteConfig(d1: D1Database): Promise<SiteConfig> {
  const db = createDb(d1);
  const [settingsRows, menuRows] = await Promise.all([
    db.select().from(settings),
    db.select().from(menus),
  ]);

  const map = new Map<string, string>();
  for (const row of settingsRows) {
    map.set(row.key, row.value);
  }

  const brand = parseJson<Record<string, unknown>>(map.get("brand"), {});
  const theme = parseJson<Record<string, unknown>>(map.get("theme"), {});
  const contact = parseJson<Record<string, unknown>>(map.get("contact"), {});
  const business = parseJson<Record<string, unknown>>(map.get("business"), {});
  const seo = parseJson<Record<string, unknown>>(map.get("seo"), {});
  const social = parseJson<Record<string, unknown>>(map.get("social"), {});
  const features = parseJson<Record<string, unknown>>(map.get("features"), {});

  const headerRow = menuRows.find((m) => m.location === "header");
  const footerRow = menuRows.find((m) => m.location === "footer");

  const headerItems = headerRow
    ? normalizeMenu(parseJson<MenuItem[]>(headerRow.items, []))
    : DEFAULT_SITE_CONFIG.menus.header;
  const footerItems = footerRow
    ? normalizeMenu(parseJson<MenuItem[]>(footerRow.items, []))
    : DEFAULT_SITE_CONFIG.menus.footer;

  const shopName =
    typeof brand.shop_name === "string" && brand.shop_name.trim()
      ? brand.shop_name.trim()
      : DEFAULT_SITE_CONFIG.shopName;

  return {
    shopName,
    tagline:
      typeof brand.tagline === "string"
        ? brand.tagline
        : DEFAULT_SITE_CONFIG.tagline,
    logoUrl: mediaUrlOrNull(brand.logo_key),
    logoDarkUrl: mediaUrlOrNull(brand.logo_dark_key),
    faviconUrl: mediaUrlOrNull(brand.favicon_key),
    currency:
      typeof business.currency === "string" && business.currency.trim()
        ? business.currency
        : "INR",
    theme: {
      ...DEFAULT_THEME,
      primary:
        typeof theme.primary_color === "string" && theme.primary_color
          ? theme.primary_color
          : DEFAULT_THEME.primary,
      secondary:
        typeof theme.secondary_color === "string" && theme.secondary_color
          ? theme.secondary_color
          : DEFAULT_THEME.secondary,
      accent:
        typeof theme.accent_color === "string" && theme.accent_color
          ? theme.accent_color
          : DEFAULT_THEME.accent,
      fontSans:
        typeof theme.font === "string" && theme.font
          ? theme.font
          : DEFAULT_THEME.fontSans,
      borderRadius:
        typeof theme.border_radius === "string" && theme.border_radius
          ? theme.border_radius
          : DEFAULT_THEME.borderRadius,
    },
    contact: {
      phone: typeof contact.phone === "string" ? contact.phone : "",
      whatsapp: typeof contact.whatsapp === "string" ? contact.whatsapp : "",
      email: typeof contact.email === "string" ? contact.email : "",
      address: typeof contact.address === "string" ? contact.address : "",
      city: typeof contact.city === "string" ? contact.city : "",
      state: typeof contact.state === "string" ? contact.state : "",
      pincode: typeof contact.pincode === "string" ? contact.pincode : "",
      mapEmbedUrl:
        typeof contact.map_embed_url === "string" ? contact.map_embed_url : "",
      businessHours:
        typeof contact.business_hours === "string" ? contact.business_hours : "",
    },
    social: {
      instagram: typeof social.instagram === "string" ? social.instagram : "",
      facebook: typeof social.facebook === "string" ? social.facebook : "",
      youtube: typeof social.youtube === "string" ? social.youtube : "",
    },
    features: {
      enableShop: features.enable_shop !== false,
      enableRepairs: features.enable_repairs !== false,
      enablePickup: features.enable_pickup !== false,
      enableCod: features.enable_cod !== false,
      enablePayAtShop: features.enable_pay_at_shop !== false,
    },
    seo: {
      title:
        typeof seo.default_title === "string" && seo.default_title.trim()
          ? seo.default_title
          : shopName,
      description:
        typeof seo.default_description === "string"
          ? seo.default_description
          : DEFAULT_SITE_CONFIG.seo.description,
      ogImageUrl: mediaUrlOrNull(seo.og_image_key),
    },
    menus: {
      header: headerItems,
      footer: footerItems,
    },
    footerText:
      typeof business.invoice_footer === "string" &&
      business.invoice_footer.trim()
        ? business.invoice_footer
        : DEFAULT_SITE_CONFIG.footerText,
  };
}
