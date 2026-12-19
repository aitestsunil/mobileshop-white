import { Hono } from "hono";
import { asc, eq } from "drizzle-orm";
import { createDb } from "../db";
import { categories } from "../db/schema";
import { categorySchema, slugify } from "../lib/validation";
import { requireOwner, type AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const categoriesRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

// GET /api/admin/categories
categoriesRouter.get("/categories", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const items = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.type), asc(categories.sortOrder), asc(categories.name));
    return c.json({ items }, 200);
  } catch (err) {
    console.error("GET /api/admin/categories error:", err);
    return c.json({ error: "Failed to load categories." }, 500);
  }
});

// POST /api/admin/categories
categoriesRouter.post("/categories", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid category data.";
      return c.json({ error: msg }, 400);
    }

    const db = createDb(c.env.DB);
    const id = crypto.randomUUID();
    const baseSlug = slugify(parsed.data.slug || parsed.data.name);
    let slug = baseSlug;
    let suffix = 2;

    while (suffix < 100) {
      const existing = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, slug))
        .limit(1);
      if (!existing[0]) break;
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    await db.insert(categories).values({
      id,
      name: parsed.data.name,
      slug,
      type: parsed.data.type,
      sortOrder: parsed.data.sortOrder,
    });

    return c.json(
      { item: { id, name: parsed.data.name, slug, type: parsed.data.type, sortOrder: parsed.data.sortOrder } },
      201,
    );
  } catch (err) {
    console.error("POST /api/admin/categories error:", err);
    return c.json({ error: "Failed to create category." }, 500);
  }
});

// PUT /api/admin/categories/:id
categoriesRouter.put("/categories/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Invalid category data.";
      return c.json({ error: msg }, 400);
    }

    const db = createDb(c.env.DB);
    const existing = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);
    if (!existing[0]) {
      return c.json({ error: "Category not found." }, 404);
    }

    const slug = slugify(parsed.data.slug || parsed.data.name);
    await db
      .update(categories)
      .set({
        name: parsed.data.name,
        slug,
        type: parsed.data.type,
        sortOrder: parsed.data.sortOrder,
      })
      .where(eq(categories.id, id));

    return c.json(
      { item: { id, name: parsed.data.name, slug, type: parsed.data.type, sortOrder: parsed.data.sortOrder } },
      200,
    );
  } catch (err) {
    console.error("PUT /api/admin/categories/:id error:", err);
    return c.json({ error: "Failed to update category." }, 500);
  }
});

// DELETE /api/admin/categories/:id (owner only)
categoriesRouter.delete("/categories/:id", requireOwner, async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const deleted = await db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning({ id: categories.id });
    if (deleted.length === 0) {
      return c.json({ error: "Category not found." }, 404);
    }
    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("DELETE /api/admin/categories/:id error:", err);
    return c.json({ error: "Failed to delete category." }, 500);
  }
});
