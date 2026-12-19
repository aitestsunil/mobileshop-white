import { Hono } from "hono";
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import {
  banners,
  categories,
  customers,
  orderItems,
  orders,
  pages,
  productImages,
  products,
  repairServices,
  settings,
} from "../db/schema";
import { loadPublicSiteConfig } from "../lib/publicConfig";
import type { Env } from "../types";

export const publicRouter = new Hono<{ Bindings: Env }>();

function mediaUrl(key: string | null): string | null {
  if (!key) return null;
  if (key.startsWith("http://") || key.startsWith("https://") || key.startsWith("/")) {
    return key;
  }
  return `/media/${key}`;
}

/** Public-safe product projection — NEVER includes `imei`. */
function toPublicProduct(
  row: typeof products.$inferSelect,
  thumbnailKey: string | null,
) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    slug: row.slug,
    brand: row.brand,
    model: row.model,
    description: row.description,
    price: row.price,
    mrp: row.mrp,
    stock: row.stock,
    condition: row.condition,
    storage: row.storage,
    ram: row.ram,
    color: row.color,
    batteryHealth: row.batteryHealth,
    warrantyMonths: row.warrantyMonths,
    status: row.status,
    categoryId: row.categoryId,
    thumbnailUrl: mediaUrl(thumbnailKey),
  };
}

// 1. GET /api/public/config
publicRouter.get("/public/config", async (c) => {
  try {
    const config = await loadPublicSiteConfig(c.env.DB);
    return c.json(config, 200, {
      "Cache-Control": "public, max-age=60",
    });
  } catch (err) {
    console.error("GET /api/public/config error:", err);
    return c.json({ error: "Unable to load site configuration." }, 500);
  }
});

// 2. GET /api/public/banners?placement=
publicRouter.get("/public/banners", async (c) => {
  try {
    const placement = c.req.query("placement")?.trim();
    const db = createDb(c.env.DB);
    const nowIso = new Date().toISOString();

    const rows =
      placement === "home_hero" ||
      placement === "home_middle" ||
      placement === "announcement_bar"
        ? await db
            .select()
            .from(banners)
            .where(and(eq(banners.active, true), eq(banners.placement, placement)))
            .orderBy(asc(banners.sortOrder))
        : await db
            .select()
            .from(banners)
            .where(eq(banners.active, true))
            .orderBy(asc(banners.sortOrder));

    const active = rows.filter((b) => {
      if (b.startsAt && b.startsAt > nowIso) return false;
      if (b.endsAt && b.endsAt < nowIso) return false;
      return true;
    });

    return c.json(
      {
        items: active.map((b) => ({
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          imageUrl: mediaUrl(b.imageKey),
          buttonText: b.buttonText,
          buttonUrl: b.buttonUrl,
          placement: b.placement,
        })),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/banners error:", err);
    return c.json({ error: "Failed to load banners." }, 500);
  }
});

// 3. GET /api/public/pages/:slug (published only)
publicRouter.get("/public/pages/:slug", async (c) => {
  try {
    const slug = c.req.param("slug").trim().toLowerCase();
    const db = createDb(c.env.DB);
    const rows = await db
      .select()
      .from(pages)
      .where(and(eq(pages.slug, slug), eq(pages.status, "published")))
      .limit(1);

    const page = rows[0];
    if (!page) {
      return c.json({ error: "Page not found." }, 404);
    }

    let blocks: unknown[] = [];
    try {
      blocks = JSON.parse(page.blocks) as unknown[];
    } catch {
      blocks = [];
    }

    return c.json(
      {
        page: {
          id: page.id,
          title: page.title,
          slug: page.slug,
          seoTitle: page.seoTitle,
          seoDescription: page.seoDescription,
          blocks,
        },
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/pages/:slug error:", err);
    return c.json({ error: "Failed to load page." }, 500);
  }
});

// 4. GET /api/public/products
publicRouter.get("/public/products", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const type = c.req.query("type")?.trim();
    const category = c.req.query("category")?.trim();
    const brand = c.req.query("brand")?.trim();
    const condition = c.req.query("condition")?.trim();
    const storage = c.req.query("storage")?.trim();
    const search = c.req.query("search")?.trim();
    const sort = c.req.query("sort")?.trim() ?? "newest";
    const includeSold = c.req.query("includeSold") === "true";
    const minPriceRaw = c.req.query("minPrice");
    const maxPriceRaw = c.req.query("maxPrice");
    const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(c.req.query("limit") ?? "12", 10) || 12),
    );
    const offset = (page - 1) * limit;

    const conditions = [];
    if (includeSold) {
      conditions.push(inArray(products.status, ["active", "sold"]));
    } else {
      conditions.push(eq(products.status, "active"));
    }

    if (type === "preowned_phone" || type === "accessory") {
      conditions.push(eq(products.type, type));
    }
    if (category) {
      conditions.push(eq(products.categoryId, category));
    }
    if (brand) {
      conditions.push(eq(products.brand, brand));
    }
    if (condition === "like_new" || condition === "good" || condition === "fair") {
      conditions.push(eq(products.condition, condition));
    }
    if (storage) {
      conditions.push(eq(products.storage, storage));
    }
    if (minPriceRaw !== undefined && minPriceRaw !== "") {
      const minP = Number.parseInt(minPriceRaw, 10);
      if (Number.isFinite(minP) && minP >= 0) {
        conditions.push(gte(products.price, minP));
      }
    }
    if (maxPriceRaw !== undefined && maxPriceRaw !== "") {
      const maxP = Number.parseInt(maxPriceRaw, 10);
      if (Number.isFinite(maxP) && maxP >= 0) {
        conditions.push(lte(products.price, maxP));
      }
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(products.title, pattern),
          like(products.brand, pattern),
          like(products.model, pattern),
        ),
      );
    }

    const whereClause = and(...conditions);

    const statusOrder = sql`CASE WHEN ${products.status} = 'sold' THEN 1 ELSE 0 END`;
    const secondaryOrder =
      sort === "price_asc"
        ? asc(products.price)
        : sort === "price_desc"
          ? desc(products.price)
          : desc(products.createdAt);

    const [rows, countRows] = await Promise.all([
      db
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(asc(statusOrder), secondaryOrder)
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(products)
        .where(whereClause),
    ]);

    const productIds = rows.map((r) => r.id);
    const thumbMap = new Map<string, string>();
    if (productIds.length > 0) {
      const imgs = await db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.sortOrder));
      for (const img of imgs) {
        if (!thumbMap.has(img.productId)) {
          thumbMap.set(img.productId, img.r2Key);
        }
      }
    }

    const total = Number(countRows[0]?.count ?? 0);
    return c.json(
      {
        items: rows.map((r) => toPublicProduct(r, thumbMap.get(r.id) ?? null)),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/products error:", err);
    return c.json({ error: "Failed to load products." }, 500);
  }
});

// 5. GET /api/public/products/:slug
publicRouter.get("/public/products/:slug", async (c) => {
  try {
    const slug = c.req.param("slug").trim();
    const db = createDb(c.env.DB);
    const rows = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.slug, slug),
          inArray(products.status, ["active", "sold"]),
        ),
      )
      .limit(1);

    const product = rows[0];
    if (!product) {
      return c.json({ error: "Product not found." }, 404);
    }

    const [imgs, relatedRows] = await Promise.all([
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.sortOrder)),
      db
        .select()
        .from(products)
        .where(
          and(
            eq(products.status, "active"),
            eq(products.type, product.type),
            eq(products.brand, product.brand),
            sql`${products.id} != ${product.id}`,
          ),
        )
        .limit(4),
    ]);

    const relatedIds = relatedRows.map((r) => r.id);
    const relThumbs = new Map<string, string>();
    if (relatedIds.length > 0) {
      const relImgs = await db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, relatedIds))
        .orderBy(asc(productImages.sortOrder));
      for (const img of relImgs) {
        if (!relThumbs.has(img.productId)) {
          relThumbs.set(img.productId, img.r2Key);
        }
      }
    }

    return c.json(
      {
        product: toPublicProduct(product, imgs[0]?.r2Key ?? null),
        images: imgs.map((img) => ({
          id: img.id,
          url: mediaUrl(img.r2Key),
          sortOrder: img.sortOrder,
        })),
        related: relatedRows.map((r) =>
          toPublicProduct(r, relThumbs.get(r.id) ?? null),
        ),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/products/:slug error:", err);
    return c.json({ error: "Failed to load product." }, 500);
  }
});

// 6. GET /api/public/filters
publicRouter.get("/public/filters", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const [activeProducts, catRows] = await Promise.all([
      db
        .select({
          brand: products.brand,
          storage: products.storage,
          price: products.price,
          type: products.type,
        })
        .from(products)
        .where(eq(products.status, "active")),
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    ]);

    const brandSet = new Set<string>();
    const storageSet = new Set<string>();
    let minPrice = Infinity;
    let maxPrice = 0;

    for (const p of activeProducts) {
      if (p.brand) brandSet.add(p.brand);
      if (p.storage) storageSet.add(p.storage);
      if (p.price < minPrice) minPrice = p.price;
      if (p.price > maxPrice) maxPrice = p.price;
    }

    return c.json(
      {
        brands: Array.from(brandSet).sort(),
        storages: Array.from(storageSet).sort(),
        categories: catRows,
        priceRange: {
          min: minPrice === Infinity ? 0 : minPrice,
          max: maxPrice,
        },
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/filters error:", err);
    return c.json({ error: "Failed to load filters." }, 500);
  }
});

// Public repair services list for repair_services_grid block
publicRouter.get("/public/repair-services", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const items = await db
      .select()
      .from(repairServices)
      .orderBy(asc(repairServices.brand), asc(repairServices.model));
    return c.json({ items }, 200);
  } catch (err) {
    console.error("GET /api/public/repair-services error:", err);
    return c.json({ error: "Failed to load repair services." }, 500);
  }
});

// Simple in-memory rate limit per IP for POST /api/orders
const orderRateMap = new Map<string, { count: number; resetAt: number }>();

function checkOrderRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = orderRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    orderRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 10) return false;
  entry.count += 1;
  return true;
}

const createOrderSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  address: z.string().trim().min(5, "Address is required").max(500),
  city: z.string().trim().min(2, "City is required").max(100),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  notes: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(["cod", "pay_at_shop"]),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        qty: z.number().int().min(1).max(20),
      }),
    )
    .min(1, "Your cart is empty"),
});

// 7. POST /api/orders (atomic D1 batch, server-side price & stock verification)
publicRouter.post("/orders", async (c) => {
  try {
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    if (!checkOrderRateLimit(ip)) {
      return c.json(
        { error: "Too many order requests. Please wait a minute and try again." },
        429,
      );
    }

    const body = await c.req.json().catch(() => null);
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid order details.";
      return c.json({ error: msg }, 400);
    }

    const data = parsed.data;
    const config = await loadPublicSiteConfig(c.env.DB);
    if (!config.features.enableShop) {
      return c.json({ error: "Online ordering is currently disabled." }, 403);
    }
    if (data.paymentMethod === "cod" && !config.features.enableCod) {
      return c.json({ error: "Cash on Delivery is not available." }, 400);
    }
    if (
      data.paymentMethod === "pay_at_shop" &&
      !config.features.enablePayAtShop
    ) {
      return c.json({ error: "Pay at Shop is not available." }, 400);
    }

    const db = createDb(c.env.DB);
    const productIds = data.items.map((i) => i.productId);
    const dbProducts = await db
      .select()
      .from(products)
      .where(inArray(products.id, productIds));

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    let subtotal = 0;

    const lineItems: Array<{
      id: string;
      product: typeof products.$inferSelect;
      qty: number;
    }> = [];

    for (const reqItem of data.items) {
      const prod = productMap.get(reqItem.productId);
      if (!prod || prod.status !== "active") {
        return c.json(
          { error: "One or more items in your cart are no longer available." },
          400,
        );
      }
      if (prod.stock < reqItem.qty) {
        return c.json(
          { error: `Insufficient stock for ${prod.title}.` },
          400,
        );
      }
      subtotal += prod.price * reqItem.qty;
      lineItems.push({
        id: crypto.randomUUID(),
        product: prod,
        qty: reqItem.qty,
      });
    }

    // Read order prefix from settings.business
    const bizRows = await db
      .select()
      .from(settings)
      .where(eq(settings.key, "business"))
      .limit(1);
    let orderPrefix = "ORD-";
    if (bizRows[0]?.value) {
      try {
        const biz = JSON.parse(bizRows[0].value) as { order_prefix?: string };
        if (biz.order_prefix?.trim()) orderPrefix = biz.order_prefix.trim();
      } catch {
        orderPrefix = "ORD-";
      }
    }

    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `${orderPrefix}${Date.now().toString().slice(-4)}${randomCode}`;

    // Upsert customer by phone
    const existingCust = await db
      .select()
      .from(customers)
      .where(eq(customers.phone, data.phone))
      .limit(1);
    const customerId = existingCust[0]?.id ?? crypto.randomUUID();

    const batchStatements: D1PreparedStatement[] = [];

    if (existingCust[0]) {
      batchStatements.push(
        c.env.DB.prepare(
          "UPDATE customers SET name = ?, email = ?, address = ?, city = ?, pincode = ? WHERE id = ?",
        ).bind(
          data.name,
          data.email || existingCust[0].email,
          data.address,
          data.city,
          data.pincode,
          customerId,
        ),
      );
    } else {
      batchStatements.push(
        c.env.DB.prepare(
          "INSERT INTO customers (id, name, phone, email, address, city, pincode, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(
          customerId,
          data.name,
          data.phone,
          data.email || null,
          data.address,
          data.city,
          data.pincode,
          now,
        ),
      );
    }

    batchStatements.push(
      c.env.DB.prepare(
        "INSERT INTO orders (id, order_number, customer_id, status, payment_method, payment_status, subtotal, discount, total, notes, created_at) VALUES (?, ?, ?, 'pending', ?, 'unpaid', ?, 0, ?, ?, ?)",
      ).bind(
        orderId,
        orderNumber,
        customerId,
        data.paymentMethod,
        subtotal,
        subtotal,
        data.notes || null,
        now,
      ),
    );

    for (const item of lineItems) {
      batchStatements.push(
        c.env.DB.prepare(
          "INSERT INTO order_items (id, order_id, product_id, title_snapshot, price, qty) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(
          item.id,
          orderId,
          item.product.id,
          item.product.title,
          item.product.price,
          item.qty,
        ),
      );

      const newStock = Math.max(0, item.product.stock - item.qty);
      const shouldMarkSold =
        item.product.type === "preowned_phone" && newStock === 0;

      batchStatements.push(
        c.env.DB.prepare(
          shouldMarkSold
            ? "UPDATE products SET stock = ?, status = 'sold', updated_at = ? WHERE id = ?"
            : "UPDATE products SET stock = ?, updated_at = ? WHERE id = ?",
        ).bind(newStock, now, item.product.id),
      );
    }

    await c.env.DB.batch(batchStatements);

    return c.json(
      {
        orderNumber,
        total: subtotal,
        paymentMethod: data.paymentMethod,
      },
      201,
    );
  } catch (err) {
    console.error("POST /api/orders error:", err);
    return c.json({ error: "Failed to place order. Please try again." }, 500);
  }
});

// 8. GET /api/public/orders/:orderNumber?phone=
publicRouter.get("/public/orders/:orderNumber", async (c) => {
  try {
    const orderNumber = c.req.param("orderNumber").trim();
    const phone = c.req.query("phone")?.trim() ?? "";

    if (!phone) {
      return c.json({ error: "Phone number is required." }, 400);
    }

    const db = createDb(c.env.DB);
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);
    const order = orderRows[0];
    if (!order) {
      return c.json({ error: "Order not found." }, 404);
    }

    const custRows = await db
      .select()
      .from(customers)
      .where(eq(customers.id, order.customerId))
      .limit(1);
    const customer = custRows[0];
    if (!customer || customer.phone !== phone) {
      return c.json({ error: "Order not found." }, 404);
    }

    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));

    return c.json(
      {
        order: {
          orderNumber: order.orderNumber,
          status: order.status,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          subtotal: order.subtotal,
          discount: order.discount,
          total: order.total,
          notes: order.notes,
          createdAt: order.createdAt,
          customer: {
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            city: customer.city,
            pincode: customer.pincode,
          },
          items: items.map((i) => ({
            id: i.id,
            title: i.titleSnapshot,
            price: i.price,
            qty: i.qty,
          })),
        },
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/orders/:orderNumber error:", err);
    return c.json({ error: "Failed to load order." }, 500);
  }
});
