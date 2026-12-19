import { Hono } from "hono";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import { admins, banners, menus, pages, settings, type SettingKey } from "../db/schema";
import { hashPasswordPbkdf2, verifyPasswordPbkdf2 } from "../lib/auth";
import { slugify } from "../lib/validation";
import { requireOwner, type AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const cmsAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

// Protect all Online Store / Settings / Staff routes as owner-only
cmsAdminRouter.post("/auth/change-password", async (c) => {
  const admin = c.get("admin");
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid password" }, 400);
  }
  const db = createDb(c.env.DB);
  const rows = await db.select().from(admins).where(eq(admins.id, admin.id)).limit(1);
  const row = rows[0];
  if (!row) return c.json({ error: "Account not found." }, 404);
  const ok = await verifyPasswordPbkdf2(parsed.data.currentPassword, row.passwordHash);
  if (!ok) return c.json({ error: "Current password is incorrect." }, 400);
  const nextHash = await hashPasswordPbkdf2(parsed.data.newPassword);
  await db.update(admins).set({ passwordHash: nextHash }).where(eq(admins.id, admin.id));
  return c.json({ ok: true }, 200);
});

cmsAdminRouter.use("/settings*", requireOwner);
cmsAdminRouter.use("/pages*", requireOwner);
cmsAdminRouter.use("/menus*", requireOwner);
cmsAdminRouter.use("/banners*", requireOwner);
cmsAdminRouter.use("/staff*", requireOwner);

// ============================================================================
// Settings
// ============================================================================
cmsAdminRouter.get("/settings", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db.select().from(settings);
  const result: Record<string, unknown> = {};
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = {};
    }
  }
  return c.json({ settings: result }, 200);
});

const ALLOWED_KEYS: SettingKey[] = [
  "brand",
  "theme",
  "contact",
  "business",
  "seo",
  "social",
  "features",
  "repair_slots",
  "repair_templates",
  "order_templates",
];

cmsAdminRouter.put("/settings/:key", async (c) => {
  const key = c.req.param("key") as SettingKey;
  if (!ALLOWED_KEYS.includes(key)) {
    return c.json({ error: "Invalid settings key." }, 400);
  }
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return c.json({ error: "Settings payload must be a JSON object." }, 400);
  }
  const db = createDb(c.env.DB);
  const now = new Date().toISOString();
  await db
    .insert(settings)
    .values({ key, value: JSON.stringify(body), updatedAt: now })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: JSON.stringify(body), updatedAt: now },
    });
  return c.json({ ok: true }, 200);
});

// ============================================================================
// Pages
// ============================================================================
cmsAdminRouter.get("/pages", async (c) => {
  const db = createDb(c.env.DB);
  const items = await db.select().from(pages).orderBy(asc(pages.sortOrder), asc(pages.title));
  return c.json({ items }, 200);
});

const pageSchema = z.object({
  title: z.string().trim().min(1).max(160),
  slug: z.string().trim().max(160).optional(),
  status: z.enum(["draft", "published"]).default("draft"),
  showInMenu: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).optional().default(0),
  seoTitle: z.string().trim().max(160).optional().nullable(),
  seoDescription: z.string().trim().max(320).optional().nullable(),
  blocks: z.array(z.unknown()).default([]),
});

cmsAdminRouter.post("/pages", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = pageSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid page" }, 400);
  }
  const d = parsed.data;
  const db = createDb(c.env.DB);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const slug = slugify(d.slug || d.title);
  await db.insert(pages).values({
    id,
    title: d.title,
    slug,
    status: d.status,
    showInMenu: d.showInMenu,
    sortOrder: d.sortOrder,
    seoTitle: d.seoTitle || null,
    seoDescription: d.seoDescription || null,
    blocks: JSON.stringify(d.blocks),
    createdAt: now,
    updatedAt: now,
  });
  return c.json({ id, slug }, 201);
});

cmsAdminRouter.put("/pages/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = pageSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid page" }, 400);
  }
  const d = parsed.data;
  const db = createDb(c.env.DB);
  const slug = slugify(d.slug || d.title);
  await db
    .update(pages)
    .set({
      title: d.title,
      slug,
      status: d.status,
      showInMenu: d.showInMenu,
      sortOrder: d.sortOrder,
      seoTitle: d.seoTitle || null,
      seoDescription: d.seoDescription || null,
      blocks: JSON.stringify(d.blocks),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(pages.id, id));
  return c.json({ ok: true, slug }, 200);
});

cmsAdminRouter.delete("/pages/:id", async (c) => {
  const id = c.req.param("id");
  const db = createDb(c.env.DB);
  await db.delete(pages).where(eq(pages.id, id));
  return c.json({ ok: true }, 200);
});

// ============================================================================
// Menus
// ============================================================================
cmsAdminRouter.get("/menus", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db.select().from(menus);
  return c.json(
    {
      items: rows.map((r) => {
        let parsed: unknown[] = [];
        try {
          parsed = JSON.parse(r.items) as unknown[];
        } catch {
          parsed = [];
        }
        return { id: r.id, location: r.location, items: parsed };
      }),
    },
    200,
  );
});

cmsAdminRouter.put("/menus/:location", async (c) => {
  const location = c.req.param("location");
  if (location !== "header" && location !== "footer") {
    return c.json({ error: "Invalid menu location." }, 400);
  }
  const body = (await c.req.json().catch(() => null)) as { items?: unknown[] } | null;
  if (!Array.isArray(body?.items)) {
    return c.json({ error: "items must be an array." }, 400);
  }
  const db = createDb(c.env.DB);
  const id = location === "header" ? "menu_header" : "menu_footer";
  await db
    .insert(menus)
    .values({ id, location, items: JSON.stringify(body.items) })
    .onConflictDoUpdate({
      target: menus.id,
      set: { items: JSON.stringify(body.items) },
    });
  return c.json({ ok: true }, 200);
});

// ============================================================================
// Banners
// ============================================================================
cmsAdminRouter.get("/banners", async (c) => {
  const db = createDb(c.env.DB);
  const items = await db.select().from(banners).orderBy(asc(banners.sortOrder));
  return c.json({ items }, 200);
});

const bannerSchema = z.object({
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().max(300).optional().nullable(),
  imageKey: z.string().trim().optional().nullable(),
  buttonText: z.string().trim().max(80).optional().nullable(),
  buttonUrl: z.string().trim().max(300).optional().nullable(),
  placement: z.enum(["home_hero", "home_middle", "announcement_bar"]),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  startsAt: z.string().trim().optional().nullable(),
  endsAt: z.string().trim().optional().nullable(),
});

cmsAdminRouter.post("/banners", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = bannerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid banner" }, 400);
  }
  const id = crypto.randomUUID();
  const db = createDb(c.env.DB);
  await db.insert(banners).values({ id, ...parsed.data });
  return c.json({ id }, 201);
});

cmsAdminRouter.put("/banners/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = bannerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid banner" }, 400);
  }
  const db = createDb(c.env.DB);
  await db.update(banners).set(parsed.data).where(eq(banners.id, id));
  return c.json({ ok: true }, 200);
});

cmsAdminRouter.delete("/banners/:id", async (c) => {
  const id = c.req.param("id");
  const db = createDb(c.env.DB);
  await db.delete(banners).where(eq(banners.id, id));
  return c.json({ ok: true }, 200);
});

// ============================================================================
// Staff / Admins
// ============================================================================
cmsAdminRouter.get("/staff", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db
    .select({
      id: admins.id,
      name: admins.name,
      email: admins.email,
      role: admins.role,
      active: admins.active,
      createdAt: admins.createdAt,
    })
    .from(admins);
  return c.json({ items: rows }, 200);
});

cmsAdminRouter.post("/staff", async (c) => {
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().transform((v) => v.toLowerCase()),
    password: z.string().min(8),
    role: z.enum(["owner", "staff"]).default("staff"),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid staff data" }, 400);
  }
  const db = createDb(c.env.DB);
  const id = crypto.randomUUID();
  const passwordHash = await hashPasswordPbkdf2(parsed.data.password);
  await db.insert(admins).values({
    id,
    name: parsed.data.name,
    email: parsed.data.email,
    passwordHash,
    role: parsed.data.role,
    active: true,
    createdAt: new Date().toISOString(),
  });
  return c.json({ id }, 201);
});

cmsAdminRouter.put("/staff/:id", async (c) => {
  const id = c.req.param("id");
  const currentAdmin = c.get("admin");
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    role: z.enum(["owner", "staff"]).optional(),
    active: z.boolean().optional(),
    password: z.string().min(8).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
  }
  if (id === currentAdmin.id && parsed.data.active === false) {
    return c.json({ error: "You cannot disable your own account." }, 400);
  }
  const db = createDb(c.env.DB);
  const updates: Record<string, unknown> = {};
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;
  if (parsed.data.active !== undefined) updates.active = parsed.data.active;
  if (parsed.data.password) {
    updates.passwordHash = await hashPasswordPbkdf2(parsed.data.password);
  }
  await db.update(admins).set(updates).where(eq(admins.id, id));
  return c.json({ ok: true }, 200);
});
