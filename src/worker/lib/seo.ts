import { and, eq } from "drizzle-orm";
import { createDb } from "../db";
import { pages, productImages, products, settings } from "../db/schema";
import type { Env } from "../types";
import { escapeAttr } from "./security";

export interface SeoPayload {
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  ogType: "website" | "product";
  favicon: string;
  themeColor: string;
  jsonLd: Record<string, unknown>[];
}

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function buildSeoData(env: Env, url: URL): Promise<SeoPayload> {
  const db = createDb(env.DB);
  const origin = url.origin;
  const pathname = url.pathname.replace(/\/+$/, "") || "/";

  const settingRows = await db.select().from(settings);
  const map: Record<string, string> = {};
  for (const r of settingRows) map[r.key] = r.value;

  const brand = parseJson<{
    shop_name?: string;
    tagline?: string;
    logo_key?: string | null;
    favicon_key?: string | null;
    og_image_key?: string | null;
  }>(map.brand, {});
  const contact = parseJson<{
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    pincode?: string;
    hours?: string;
    map_url?: string;
  }>(map.contact, {});
  const seoDefault = parseJson<{
    default_title?: string;
    default_description?: string;
    title?: string;
    description?: string;
  }>(map.seo, {});
  const theme = parseJson<{ primary?: string }>(map.theme, {});

  const shopName = brand.shop_name?.trim() || "Mobile Store";
  const defaultTitle =
    seoDefault.default_title?.trim() ||
    seoDefault.title?.trim() ||
    (brand.tagline ? `${shopName} — ${brand.tagline}` : shopName);
  const defaultDesc =
    seoDefault.default_description?.trim() ||
    seoDefault.description?.trim() ||
    brand.tagline?.trim() ||
    `Shop smartphones, accessories, and repairs at ${shopName}.`;
  const favicon = brand.favicon_key ? `${origin}/media/${brand.favicon_key}` : "";
  const defaultOg = brand.og_image_key
    ? `${origin}/media/${brand.og_image_key}`
    : brand.logo_key
      ? `${origin}/media/${brand.logo_key}`
      : "";
  const themeColor = theme.primary?.trim() || "#111827";

  const localBusiness: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "MobilePhoneStore",
    name: shopName,
    url: origin,
    ...(defaultOg ? { image: defaultOg } : {}),
    ...(contact.phone ? { telephone: contact.phone } : {}),
    ...(contact.email ? { email: contact.email } : {}),
    ...(contact.hours ? { openingHours: contact.hours } : {}),
    ...(contact.address || contact.city
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: contact.address ?? "",
            addressLocality: contact.city ?? "",
            postalCode: contact.pincode ?? "",
            addressCountry: "IN",
          },
        }
      : {}),
  };

  let title = defaultTitle;
  let description = defaultDesc;
  let ogImage = defaultOg;
  let ogType: "website" | "product" = "website";
  const jsonLd: Record<string, unknown>[] = [localBusiness];

  if (pathname === "/phones") {
    title = `Phones | ${shopName}`;
    description = `Browse new and pre-owned smartphones at ${shopName}.`;
  } else if (pathname === "/accessories") {
    title = `Accessories | ${shopName}`;
    description = `Shop mobile chargers, cases, audio, and accessories at ${shopName}.`;
  } else if (pathname === "/repair") {
    title = `Mobile Repair Booking | ${shopName}`;
    description = `Book fast, reliable mobile phone repairs at ${shopName}.`;
  } else if (pathname === "/track") {
    title = `Track Repair | ${shopName}`;
    description = `Check your live repair booking status at ${shopName}.`;
  } else if (pathname.startsWith("/product/")) {
    const slug = pathname.slice("/product/".length).trim().toLowerCase();
    const rows = await db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.status, "active")))
      .limit(1);
    const product = rows[0];
    if (product) {
      const imgs = await db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .limit(1);
      const imgUrl = imgs[0]?.r2Key ? `${origin}/media/${imgs[0].r2Key}` : defaultOg;
      const seoTitle = product.seoTitle?.trim() || `${product.title} | ${shopName}`;
      const seoDesc = (
        product.seoDescription?.trim() ||
        product.description ||
        `${product.title} available at ${shopName}.`
      ).slice(0, 160);

      title = seoTitle;
      description = seoDesc;
      ogImage = imgUrl;
      ogType = "product";

      const isUsed = product.type === "preowned_phone";
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.title,
        description: seoDesc,
        ...(imgUrl ? { image: [imgUrl] } : {}),
        ...(product.brand ? { brand: { "@type": "Brand", name: product.brand } } : {}),
        offers: {
          "@type": "Offer",
          url: `${origin}/product/${product.slug}`,
          priceCurrency: "INR",
          price: (product.price / 100).toFixed(2),
          itemCondition: isUsed
            ? "https://schema.org/UsedCondition"
            : "https://schema.org/NewCondition",
          availability:
            product.stock > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
        },
      });
      jsonLd.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: origin },
          {
            "@type": "ListItem",
            position: 2,
            name: product.type === "accessory" ? "Accessories" : "Phones",
            item: `${origin}/${product.type === "accessory" ? "accessories" : "phones"}`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: product.title,
            item: `${origin}/product/${product.slug}`,
          },
        ],
      });
    }
  } else if (pathname.startsWith("/p/")) {
    const slug = pathname.slice("/p/".length).trim().toLowerCase();
    const rows = await db
      .select()
      .from(pages)
      .where(and(eq(pages.slug, slug), eq(pages.status, "published")))
      .limit(1);
    const page = rows[0];
    if (page) {
      title = page.seoTitle?.trim() || `${page.title} | ${shopName}`;
      description = page.seoDescription?.trim() || defaultDesc;
      const blocks = parseJson<Array<{ type?: string; items?: Array<{ q?: string; a?: string }> }>>(
        page.blocks,
        [],
      );
      const faqItems = blocks
        .filter((b) => b.type === "faq" && Array.isArray(b.items))
        .flatMap((b) => b.items ?? [])
        .filter((i) => i.q && i.a);
      if (faqItems.length > 0) {
        jsonLd.push({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map((i) => ({
            "@type": "Question",
            name: i.q,
            acceptedAnswer: {
              "@type": "Answer",
              text: i.a,
            },
          })),
        });
      }
    }
  }

  return {
    title,
    description,
    canonical: `${origin}${pathname}`,
    ogImage,
    ogType,
    favicon,
    themeColor,
    jsonLd,
  };
}

export function injectSeoHtml(res: Response, seo: SeoPayload): Response {
  const headTags = [
    `<title>${escapeAttr(seo.title)}</title>`,
    `<meta name="description" content="${escapeAttr(seo.description)}" />`,
    `<link rel="canonical" href="${escapeAttr(seo.canonical)}" />`,
    `<meta name="theme-color" content="${escapeAttr(seo.themeColor)}" />`,
    `<meta property="og:title" content="${escapeAttr(seo.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(seo.description)}" />`,
    `<meta property="og:type" content="${escapeAttr(seo.ogType)}" />`,
    `<meta property="og:url" content="${escapeAttr(seo.canonical)}" />`,
    seo.ogImage ? `<meta property="og:image" content="${escapeAttr(seo.ogImage)}" />` : "",
    `<meta name="twitter:card" content="${seo.ogImage ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${escapeAttr(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(seo.description)}" />`,
    seo.ogImage ? `<meta name="twitter:image" content="${escapeAttr(seo.ogImage)}" />` : "",
    seo.favicon ? `<link rel="icon" href="${escapeAttr(seo.favicon)}" />` : "",
    ...seo.jsonLd.map(
      (obj) =>
        `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`,
    ),
  ]
    .filter(Boolean)
    .join("\n    ");

  return new HTMLRewriter()
    .on("title", {
      element(el) {
        el.remove();
      },
    })
    .on("head", {
      element(el) {
        el.append(headTags, { html: true });
      },
    })
    .transform(res);
}
