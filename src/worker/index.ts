import { Hono } from "hono";
import { cors } from "hono/cors";
import { getCookie, setCookie } from "hono/cookie";
import { sql } from "drizzle-orm";
import {
  DEFAULT_SITE_CONFIG,
  type HealthResponse,
  type SiteConfig,
} from "../shared/config";
import { createDb } from "./db";
import { admins } from "./db/schema";
import {
  ADMIN_SESSION_COOKIE,
  createSessionToken,
  getSessionCookieOptions,
  hashPasswordPbkdf2,
  verifySessionToken,
} from "./lib/auth";
import type { Env } from "./types";

const app = new Hono<{ Bindings: Env }>();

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

app.get("/api/public/config", (c) => {
  const config: SiteConfig = DEFAULT_SITE_CONFIG;
  return c.json(config, 200, {
    "Cache-Control": "public, max-age=60, s-maxage=300",
  });
});

async function countAdmins(d1: D1Database): Promise<number> {
  const db = createDb(d1);
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(admins);
  return Number(rows[0]?.count ?? 0);
}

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

    const secret = c.env.SESSION_SECRET ?? "change-me-in-cloudflare-secrets";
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

app.get("/api/admin/me", async (c) => {
  const token = getCookie(c, ADMIN_SESSION_COOKIE);
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  const secret = c.env.SESSION_SECRET ?? "change-me-in-cloudflare-secrets";
  const session = await verifySessionToken(token, secret);
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.json(
    {
      admin: {
        id: session.sub,
        name: session.name,
        email: session.email,
        role: session.role,
      },
    },
    200,
  );
});

app.all("/api/*", (c) => {
  return c.json({ error: "Not found" }, 404);
});

// SPA fallback: any non-API route (e.g. /admin, /admin/setup) serves the React app.
app.get("*", async (c) => {
  const assetRes = await c.env.ASSETS.fetch(c.req.raw);
  if (assetRes.status !== 404) return assetRes;
  const indexUrl = new URL("/index.html", c.req.url);
  return c.env.ASSETS.fetch(new Request(indexUrl.toString(), { method: "GET" }));
});

export default app;
