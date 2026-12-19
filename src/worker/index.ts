import { Hono } from "hono";
import { cors } from "hono/cors";
import { deleteCookie, setCookie } from "hono/cookie";
import { and, eq, sql } from "drizzle-orm";
import {
  type HealthResponse,
} from "../shared/config";
import { createDb } from "./db";
import { admins, loginAttempts } from "./db/schema";
import {
  ADMIN_SESSION_COOKIE,
  createSessionToken,
  getSessionCookieOptions,
  hashPasswordPbkdf2,
  verifyPasswordPbkdf2,
} from "./lib/auth";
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
import type { Env } from "./types";

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.use("/api/*", cors());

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

app.route("/api", publicRouter);
app.route("/api", repairsPublicRouter);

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
    } | null;

    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return c.json({ error: "Email and password are required." }, 400);
    }

    const ip = getClientIp(c);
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

app.all("/api/*", (c) => {
  return c.json({ error: "Not found" }, 404);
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

// SPA fallback: any non-API route (e.g. /admin, /admin/setup) serves the React app.
app.get("*", async (c) => {
  const assetRes = await c.env.ASSETS.fetch(c.req.raw);
  if (assetRes.status !== 404) return assetRes;
  const indexUrl = new URL("/index.html", c.req.url);
  return c.env.ASSETS.fetch(new Request(indexUrl.toString(), { method: "GET" }));
});

export default app;
