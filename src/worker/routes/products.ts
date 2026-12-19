import { Hono } from "hono";
import { and, asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { createDb } from "../db";
import { productImages, products } from "../db/schema";
import {
  bulkProductActionSchema,
  productBaseSchema,
  reorderImagesSchema,
  slugify,
} from "../lib/validation";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const productsRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

function mediaUrl(key: string): string {
  return `/media/${key}`;
}

async function generateUniqueProductSlug(
  d1: D1Database,
  rawTitleOrSlug: string,
  excludeId?: string,
): Promise<string> {
  const db = createDb(d1);
  const base = slugify(rawTitleOrSlug);
  let candidate = base;
  let suffix = 2;

  while (suffix < 100) {
    const existing = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, candidate))
      .limit(1);
    const match = existing[0];
    if (!match || (excludeId && match.id === excludeId)) {
      return candidate;
    }
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

// GET /api/admin/products
productsRouter.get("/products", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const type = c.req.query("type")?.trim();
    const status = c.req.query("status")?.trim();
    const brand = c.req.query("brand")?.trim();
    const category = c.req.query("category")?.trim();
    const search = c.req.query("search")?.trim();
    const sort = c.req.query("sort")?.trim() ?? "newest";
    const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(c.req.query("limit") ?? "20", 10) || 20),
    );
    const offset = (page - 1) * limit;

    const conditions = [];
    if (type === "preowned_phone" || type === "accessory") {
      conditions.push(eq(products.type, type));
    }
    if (status === "draft" || status === "active" || status === "sold") {
      conditions.push(eq(products.status, status));
    }
    if (brand) {
      conditions.push(eq(products.brand, brand));
    }
    if (category) {
      conditions.push(eq(products.categoryId, category));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          like(products.title, pattern),
          like(products.brand, pattern),
          like(products.model, pattern),
          like(products.imei, pattern),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const orderByClause =
      sort === "price_asc"
        ? asc(products.price)
        : sort === "price_desc"
          ? desc(products.price)
          : sort === "title_asc"
            ? asc(products.title)
            : desc(products.updatedAt);

    const [rows, countRows, brandRows] = await Promise.all([
      db
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(orderByClause)
        .limit(limit)
        .offset(offset),
      db
        .select({ count: sql<number>`count(*)` })
        .from(products)
        .where(whereClause),
      db
        .selectDistinct({ brand: products.brand })
        .from(products)
        .orderBy(asc(products.brand)),
    ]);

    const productIds = rows.map((r) => r.id);
    const thumbnailMap = new Map<string, string>();
    if (productIds.length > 0) {
      const imgs = await db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.sortOrder));
      for (const img of imgs) {
        if (!thumbnailMap.has(img.productId)) {
          thumbnailMap.set(img.productId, img.r2Key);
        }
      }
    }

    const total = Number(countRows[0]?.count ?? 0);
    const items = rows.map((row) => {
      const thumbKey = thumbnailMap.get(row.id) ?? null;
      return {
        ...row,
        thumbnailKey: thumbKey,
        thumbnailUrl: thumbKey ? mediaUrl(thumbKey) : null,
      };
    });

    return c.json(
      {
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        brands: brandRows.map((b) => b.brand).filter(Boolean),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/products error:", err);
    return c.json({ error: "Failed to load products." }, 500);
  }
});

// GET /api/admin/products/:id
productsRouter.get("/products/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    const product = rows[0];
    if (!product) {
      return c.json({ error: "Product not found." }, 404);
    }

    const imgs = await db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, id))
      .orderBy(asc(productImages.sortOrder));

    return c.json(
      {
        product,
        images: imgs.map((img) => ({
          id: img.id,
          r2Key: img.r2Key,
          url: mediaUrl(img.r2Key),
          sortOrder: img.sortOrder,
        })),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/products/:id error:", err);
    return c.json({ error: "Failed to load product." }, 500);
  }
});

// POST /api/admin/products
productsRouter.post("/products", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = productBaseSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid product data.";
      return c.json({ error: msg }, 400);
    }

    const data = parsed.data;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const slug = await generateUniqueProductSlug(
      c.env.DB,
      data.slug && data.slug.length > 0 ? data.slug : data.title,
    );

    const db = createDb(c.env.DB);
    await db.insert(products).values({
      id,
      type: data.type,
      title: data.title,
      slug,
      brand: data.brand,
      model: data.model ?? null,
      description: data.description,
      price: data.price,
      mrp: data.mrp,
      stock: data.stock,
      condition: data.type === "preowned_phone" ? (data.condition ?? "good") : null,
      storage: data.type === "preowned_phone" ? (data.storage ?? null) : null,
      ram: data.type === "preowned_phone" ? (data.ram ?? null) : null,
      color: data.type === "preowned_phone" ? (data.color ?? null) : null,
      batteryHealth:
        data.type === "preowned_phone" ? (data.batteryHealth ?? null) : null,
      warrantyMonths: data.warrantyMonths,
      imei: data.type === "preowned_phone" ? (data.imei ?? null) : null,
      status: data.status,
      categoryId: data.categoryId || null,
      createdAt: now,
      updatedAt: now,
    });

    if (data.imageKeys && data.imageKeys.length > 0) {
      await db.insert(productImages).values(
        data.imageKeys.map((r2Key, idx) => ({
          id: crypto.randomUUID(),
          productId: id,
          r2Key,
          sortOrder: idx,
        })),
      );
    }

    return c.json({ id, slug }, 201);
  } catch (err) {
    console.error("POST /api/admin/products error:", err);
    return c.json({ error: "Failed to create product." }, 500);
  }
});

// PUT /api/admin/products/:id
productsRouter.put("/products/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const existing = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .limit(1);
    if (!existing[0]) {
      return c.json({ error: "Product not found." }, 404);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = productBaseSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid product data.";
      return c.json({ error: msg }, 400);
    }

    const data = parsed.data;
    const slug = await generateUniqueProductSlug(
      c.env.DB,
      data.slug && data.slug.length > 0 ? data.slug : data.title,
      id,
    );

    await db
      .update(products)
      .set({
        type: data.type,
        title: data.title,
        slug,
        brand: data.brand,
        model: data.model ?? null,
        description: data.description,
        price: data.price,
        mrp: data.mrp,
        stock: data.stock,
        condition: data.type === "preowned_phone" ? (data.condition ?? "good") : null,
        storage: data.type === "preowned_phone" ? (data.storage ?? null) : null,
        ram: data.type === "preowned_phone" ? (data.ram ?? null) : null,
        color: data.type === "preowned_phone" ? (data.color ?? null) : null,
        batteryHealth:
          data.type === "preowned_phone" ? (data.batteryHealth ?? null) : null,
        warrantyMonths: data.warrantyMonths,
        imei: data.type === "preowned_phone" ? (data.imei ?? null) : null,
        status: data.status,
        categoryId: data.categoryId || null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(products.id, id));

    if (data.imageKeys && data.imageKeys.length > 0) {
      const existingImgs = await db
        .select({ sortOrder: productImages.sortOrder, r2Key: productImages.r2Key })
        .from(productImages)
        .where(eq(productImages.productId, id));
      const existingKeys = new Set(existingImgs.map((i) => i.r2Key));
      const startOrder = existingImgs.reduce(
        (max, i) => Math.max(max, i.sortOrder + 1),
        0,
      );
      const newKeys = data.imageKeys.filter((k) => !existingKeys.has(k));
      if (newKeys.length > 0) {
        await db.insert(productImages).values(
          newKeys.map((r2Key, idx) => ({
            id: crypto.randomUUID(),
            productId: id,
            r2Key,
            sortOrder: startOrder + idx,
          })),
        );
      }
    }

    return c.json({ id, slug }, 200);
  } catch (err) {
    console.error("PUT /api/admin/products/:id error:", err);
    return c.json({ error: "Failed to update product." }, 500);
  }
});

// DELETE /api/admin/products/:id (also deletes R2 images)
productsRouter.delete("/products/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const imgs = await db
      .select({ r2Key: productImages.r2Key })
      .from(productImages)
      .where(eq(productImages.productId, id));

    const deleted = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning({ id: products.id });
    if (deleted.length === 0) {
      return c.json({ error: "Product not found." }, 404);
    }

    if (imgs.length > 0) {
      await Promise.allSettled(imgs.map((img) => c.env.MEDIA.delete(img.r2Key)));
    }

    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("DELETE /api/admin/products/:id error:", err);
    return c.json({ error: "Failed to delete product." }, 500);
  }
});

// POST /api/admin/products/bulk
productsRouter.post("/products/bulk", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = bulkProductActionSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid bulk request.";
      return c.json({ error: msg }, 400);
    }

    const { ids, action } = parsed.data;
    const db = createDb(c.env.DB);

    if (action === "delete") {
      const imgs = await db
        .select({ r2Key: productImages.r2Key })
        .from(productImages)
        .where(inArray(productImages.productId, ids));
      await db.delete(products).where(inArray(products.id, ids));
      if (imgs.length > 0) {
        await Promise.allSettled(
          imgs.map((img) => c.env.MEDIA.delete(img.r2Key)),
        );
      }
      return c.json({ ok: true, affected: ids.length }, 200);
    }

    const statusMap = {
      activate: "active",
      draft: "draft",
      mark_sold: "sold",
    } as const;

    await db
      .update(products)
      .set({
        status: statusMap[action],
        updatedAt: new Date().toISOString(),
      })
      .where(inArray(products.id, ids));

    return c.json({ ok: true, affected: ids.length }, 200);
  } catch (err) {
    console.error("POST /api/admin/products/bulk error:", err);
    return c.json({ error: "Bulk action failed." }, 500);
  }
});

// PUT /api/admin/products/:id/images (reorder)
productsRouter.put("/products/:id/images", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = reorderImagesSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "Invalid image order payload." }, 400);
    }

    const db = createDb(c.env.DB);
    await Promise.all(
      parsed.data.imageIds.map((imageId, idx) =>
        db
          .update(productImages)
          .set({ sortOrder: idx })
          .where(
            and(
              eq(productImages.id, imageId),
              eq(productImages.productId, id),
            ),
          ),
      ),
    );

    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("PUT /api/admin/products/:id/images error:", err);
    return c.json({ error: "Failed to save image order." }, 500);
  }
});

// DELETE /api/admin/products/:id/images/:imageId
productsRouter.delete("/products/:id/images/:imageId", async (c) => {
  try {
    const id = c.req.param("id");
    const imageId = c.req.param("imageId");
    const db = createDb(c.env.DB);

    const rows = await db
      .delete(productImages)
      .where(
        and(eq(productImages.id, imageId), eq(productImages.productId, id)),
      )
      .returning({ r2Key: productImages.r2Key });

    const deleted = rows[0];
    if (!deleted) {
      return c.json({ error: "Image not found." }, 404);
    }

    await c.env.MEDIA.delete(deleted.r2Key);
    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("DELETE /api/admin/products/:id/images/:imageId error:", err);
    return c.json({ error: "Failed to delete image." }, 500);
  }
});
