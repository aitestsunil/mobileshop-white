import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { and, eq, sql } from "drizzle-orm";
import {
  type HealthResponse,
} from "../shared/config";
import { createDb } from "./db";
import { admins, loginAttempts, pages, products } from "./db/schema";
import {
  ADMIN_SESSION_COOKIE,
  createSessionToken,
  getSessionCookieOptions,
  hashPasswordPbkdf2,
  verifyPasswordPbkdf2,
} from "./lib/auth";
import { runDatabaseBackup } from "./lib/backup";
import {
  applySecurityHeaders,
  verifyTurnstileIfConfigured,
} from "./lib/security";
import { buildSeoData, injectSeoHtml } from "./lib/seo";
import {
  getSessionSecret,
  requireAdmin,
  type AppVariables,
} from "./middleware/auth";
import { productsRouter } from "./routes/products";
import { categoriesRouter } from "./routes/categories";
import { uploadsRouter } from "./routes/uploads";
import { publicRouter } from "./routes/public";
import { repairsPublicRouter } from "./routes/repairsPublic";
import { repairsAdminRouter } from "./routes/repairsAdmin";
import { ordersAdminRouter } from "./routes/ordersAdmin";
import { customersAdminRouter } from "./routes/customersAdmin";
import { dashboardAdminRouter } from "./routes/dashboardAdmin";
import { cmsAdminRouter } from "./routes/cmsAdmin";
import {
  razorpayAdminRouter,
  razorpayPublicRouter,
  releaseExpiredRazorpayOrders,
} from "./routes/razorpay";
import type { Env } from "./types";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.use("*", async (c, next) => {
  await next();
  applySecurityHeaders(c.res.headers, c.req.path);
});

app.onError((err, c) => {
  console.error("Unhandled Worker error:", err);
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "Internal server error." }, 500);
  }
  return c.html(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Something went wrong</title></head><body style="font-family:system-ui,sans-serif;padding:3rem;text-align:center"><h1>Something went wrong</h1><p>Please try again in a moment.</p><a href="/">Back to home</a></body></html>`,
    500,
  );
});

app.get("/api/health", (c) => {
  const payload: HealthResponse = {
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: c.env.APP_ENV ?? "unknown",
    bindings: {
      db: Boolean(c.env.DB),
      media: Boolean(c.env.MEDIA),
    },
  };
  return c.json(payload, 200);
});

app.use("/api/public/*", async (c, next) => {
  await next();
  if (c.req.method === "GET" && c.res.status === 200) {
    c.res.headers.set(
      "Cache-Control",
      "public, max-age=60, stale-while-revalidate=300",
    );
  }
});

app.route("/api", publicRouter);
app.route("/api", repairsPublicRouter);
app.route("/api", razorpayPublicRouter);

async function countAdmins(d1: D1Database): Promise<number> {
  const db = createDb(d1);
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(admins);
  return Number(rows[0]?.count ?? 0);
}

function getClientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  const cfIp = c.req.header("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

// ============================================================================
// Public Admin Endpoints (no session required)
// ============================================================================

app.get("/api/admin/setup/status", async (c) => {
  try {
    const count = await countAdmins(c.env.DB);
    return c.json({ needsSetup: count === 0 }, 200);
  } catch (err) {
    console.error("Failed to check admin setup status:", err);
    return c.json({ error: "Unable to check setup status." }, 500);
  }
});

app.post("/api/admin/setup", async (c) => {
  try {
    const secret = getSessionSecret(c.env);
    if (!secret) {
      return c.json(
        { error: "Server configuration error: SESSION_SECRET is not set." },
        500,
      );
    }

    // Hard server-side lock: permanently disable setup once any admin exists.
    const existingCount = await countAdmins(c.env.DB);
    if (existingCount > 0) {
      return c.json({ error: "Setup has already been completed." }, 403);
    }

    const body = (await c.req.json().catch(() => null)) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
    } | null;

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!name || name.length < 2) {
      return c.json({ error: "Owner name must be at least 2 characters." }, 400);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return c.json({ error: "Please enter a valid email address." }, 400);
    }
    if (password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters." }, 400);
    }

    const id = crypto.randomUUID();
    const passwordHash = await hashPasswordPbkdf2(password);
    const db = createDb(c.env.DB);

    await db.insert(admins).values({
      id,
      name,
      email,
      passwordHash,
      role: "owner",
      active: true,
      createdAt: new Date().toISOString(),
    });

    const token = await createSessionToken(
      { sub: id, email, name, role: "owner" },
      secret,
    );
    const isSecure = new URL(c.req.url).protocol === "https:";
    setCookie(
      c,
      ADMIN_SESSION_COOKIE,
      token,
      getSessionCookieOptions(isSecure),
    );

    return c.json(
      {
        admin: { id, name, email, role: "owner" as const },
      },
      201,
    );
  } catch (err) {
    console.error("Admin setup error:", err);
    return c.json({ error: "Failed to create owner account." }, 500);
  }
});

app.post("/api/admin/login", async (c) => {
  try {
    const secret = getSessionSecret(c.env);
    if (!secret) {
      return c.json(
        { error: "Server configuration error: SESSION_SECRET is not set." },
        500,
      );
    }

    const body = (await c.req.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
      turnstileToken?: unknown;
    } | null;

    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const turnstileToken =
      typeof body?.turnstileToken === "string" ? body.turnstileToken : undefined;

    if (!email || !password) {
      return c.json({ error: "Email and password are required." }, 400);
    }

    const ip = getClientIp(c);
    const turnstileCheck = await verifyTurnstileIfConfigured(
      c.env.DB,
      turnstileToken,
      ip,
    );
    if (!turnstileCheck.ok) {
      return c.json({ error: turnstileCheck.error ?? "Security check failed." }, 403);
    }
    const db = createDb(c.env.DB);
    const now = Date.now();

    // Check rate limit for (email, ip)
    const existingAttempts = await db
      .select()
      .from(loginAttempts)
      .where(and(eq(loginAttempts.email, email), eq(loginAttempts.ip, ip)))
      .limit(1);

    const attemptRow = existingAttempts[0];
    if (attemptRow?.lockedUntil) {
      const lockedUntilMs = Date.parse(attemptRow.lockedUntil);
      if (Number.isFinite(lockedUntilMs) && lockedUntilMs > now) {
        const minutesLeft = Math.ceil((lockedUntilMs - now) / 60_000);
        return c.json(
          {
            error: `Too many failed login attempts. Try again in ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"}.`,
          },
          429,
        );
      }
    }

    // Look up admin
    const adminRows = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email))
      .limit(1);

    const admin = adminRows[0];
    const validPassword =
      admin && admin.active
        ? await verifyPasswordPbkdf2(password, admin.passwordHash)
        : false;

    if (!admin || !admin.active || !validPassword) {
      const nextAttempts =
        attemptRow &&
        (!attemptRow.lockedUntil || Date.parse(attemptRow.lockedUntil) <= now)
          ? attemptRow.attempts + 1
          : 1;
      const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now + LOCK_DURATION_MS).toISOString()
        : null;

      await db
        .insert(loginAttempts)
        .values({
          email,
          ip,
          attempts: nextAttempts,
          lockedUntil,
        })
        .onConflictDoUpdate({
          target: [loginAttempts.email, loginAttempts.ip],
          set: {
            attempts: nextAttempts,
            lockedUntil,
          },
        });

      if (shouldLock) {
        return c.json(
          {
            error:
              "Too many failed login attempts. Account locked for 15 minutes.",
          },
          429,
        );
      }

      return c.json({ error: "Invalid email or password." }, 401);
    }

    // Successful login: clear failed attempts for (email, ip)
    if (attemptRow) {
      await db
        .delete(loginAttempts)
        .where(and(eq(loginAttempts.email, email), eq(loginAttempts.ip, ip)));
    }

    const token = await createSessionToken(
      {
        sub: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
      secret,
    );
    const isSecure = new URL(c.req.url).protocol === "https:";
    setCookie(
      c,
      ADMIN_SESSION_COOKIE,
      token,
      getSessionCookieOptions(isSecure),
    );

    return c.json(
      {
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
        },
      },
      200,
    );
  } catch (err) {
    console.error("Admin login error:", err);
    return c.json({ error: "Unable to sign in right now." }, 500);
  }
});

// ============================================================================
// Protected Admin Endpoints (requireAdmin middleware)
// ============================================================================

app.use("/api/admin/*", async (c, next) => {
  const path = c.req.path;
  if (
    path === "/api/admin/login" ||
    path === "/api/admin/setup" ||
    path === "/api/admin/setup/status"
  ) {
    return next();
  }
  return requireAdmin(c, next);
});

app.get("/api/admin/me", (c) => {
  const admin = c.get("admin");
  return c.json({ admin }, 200);
});

app.post("/api/admin/logout", (c) => {
  const isSecure = new URL(c.req.url).protocol === "https:";
  deleteCookie(c, ADMIN_SESSION_COOKIE, {
    path: "/",
    httpOnly: true,
    secure: isSecure,
    sameSite: "Lax",
  });
  return c.json({ ok: true }, 200);
});

app.route("/api/admin", productsRouter);
app.route("/api/admin", categoriesRouter);
app.route("/api/admin", uploadsRouter);
app.route("/api/admin", repairsAdminRouter);
app.route("/api/admin", ordersAdminRouter);
app.route("/api/admin", customersAdminRouter);
app.route("/api/admin", dashboardAdminRouter);
app.route("/api/admin", cmsAdminRouter);
app.route("/api/admin", razorpayAdminRouter);

// Owner-only D1 -> R2 backup endpoints
app.get("/api/admin/backups", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  const listed = await c.env.MEDIA.list({ prefix: "backups/" });
  const items = listed.objects
    .map((o) => ({
      key: o.key,
      name: o.key.replace(/^backups\//, ""),
      size: o.size,
      uploaded: o.uploaded.toISOString(),
    }))
    .sort((a, b) => b.name.localeCompare(a.name));
  return c.json({ items }, 200);
});

app.post("/api/admin/backups", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  const result = await runDatabaseBackup(c.env);
  return c.json(result, 201);
});

app.get("/api/admin/backups/:name", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  const name = c.req.param("name");
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(name)) {
    return c.json({ error: "Invalid backup name." }, 400);
  }
  const object = await c.env.MEDIA.get(`backups/${name}`);
  if (!object) {
    return c.json({ error: "Backup not found." }, 404);
  }
  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
});

app.all("/api/*", (c) => {
  return c.json({ error: "Not found" }, 404);
});

// robots.txt & dynamic sitemap.xml
app.get("/robots.txt", (c) => {
  const origin = new URL(c.req.url).origin;
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

app.get("/sitemap.xml", async (c) => {
  const origin = new URL(c.req.url).origin;
  const db = createDb(c.env.DB);
  const [prodRows, pageRows] = await Promise.all([
    db
      .select({ slug: products.slug, updatedAt: products.updatedAt })
      .from(products)
      .where(eq(products.status, "active")),
    db
      .select({ slug: pages.slug, updatedAt: pages.updatedAt })
      .from(pages)
      .where(eq(pages.status, "published")),
  ]);

  const urls: Array<{ loc: string; lastmod?: string }> = [
    { loc: `${origin}/` },
    { loc: `${origin}/phones` },
    { loc: `${origin}/accessories` },
    { loc: `${origin}/repair` },
    { loc: `${origin}/track` },
    ...prodRows.map((p) => ({
      loc: `${origin}/product/${p.slug}`,
      lastmod: p.updatedAt?.slice(0, 10),
    })),
    ...pageRows.map((p) => ({
      loc: `${origin}/p/${p.slug}`,
      lastmod: p.updatedAt?.slice(0, 10),
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${u.loc.replace(/&/g, "&amp;")}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`,
  )
  .join("\n")}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
});

// Public R2 media streaming route (registered before SPA fallback).
app.get("/media/*", async (c) => {
  const key = c.req.path.replace(/^\/media\//, "");
  if (!key || key.includes("..")) {
    return c.json({ error: "Invalid media key" }, 400);
  }

  const object = await c.env.MEDIA.get(key);
  if (!object) {
    return c.json({ error: "Not found" }, 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.get("Content-Type")) {
    headers.set("Content-Type", "application/octet-stream");
  }
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");

  return new Response(object.body, { status: 200, headers });
});

// SPA fallback (MUST remain the LAST route).
app.get("*", async (c) => {
  const reqUrl = new URL(c.req.url);
  const assetRes = await c.env.ASSETS.fetch(c.req.raw);

  if (reqUrl.pathname.startsWith("/assets/") && assetRes.status === 200) {
    const res = new Response(assetRes.body, assetRes);
    res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return res;
  }

  const isHtmlRoute =
    !reqUrl.pathname.includes(".") || reqUrl.pathname.endsWith(".html");

  const baseRes =
    assetRes.status !== 404
      ? assetRes
      : await c.env.ASSETS.fetch(
          new Request(new URL("/index.html", reqUrl).toString(), {
            method: "GET",
          }),
        );

  if (!isHtmlRoute) {
    return baseRes;
  }

  const htmlRes = new Response(baseRes.body, baseRes);
  htmlRes.headers.set("Cache-Control", "no-cache");

  if (!reqUrl.pathname.startsWith("/admin")) {
    try {
      const seo = await buildSeoData(c.env, reqUrl);
      return injectSeoHtml(htmlRes, seo);
    } catch (err) {
      console.error("SEO injection error:", err);
      return htmlRes;
    }
  }

  htmlRes.headers.set("X-Robots-Tag", "noindex, nofollow");
  return htmlRes;
});

export default {
  fetch: app.fetch,
  async scheduled(
    event: ScheduledEvent,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    if (event.cron === "*/15 * * * *") {
      ctx.waitUntil(
        releaseExpiredRazorpayOrders(env).catch((err) => {
          console.error("Razorpay stock release cron failed:", err);
        }),
      );
      return;
    }
    ctx.waitUntil(
      runDatabaseBackup(env).catch((err) => {
        console.error("Scheduled D1 backup failed:", err);
      }),
    );
  },
};
