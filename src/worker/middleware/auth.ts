import { getCookie } from "hono/cookie";
import type { Context, MiddlewareHandler } from "hono";
import {
  ADMIN_SESSION_COOKIE,
  verifySessionToken,
  type SessionPayload,
} from "../lib/auth";
import type { Env } from "../types";

export type AppVariables = {
  admin: {
    id: string;
    name: string;
    email: string;
    role: "owner" | "staff";
  };
};

export type AppContext = Context<{
  Bindings: Env;
  Variables: AppVariables;
}>;

export function getSessionSecret(env: Env): string | null {
  const secret = env.SESSION_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

export const requireAdmin: MiddlewareHandler<{
  Bindings: Env;
  Variables: AppVariables;
}> = async (c, next) => {
  const secret = getSessionSecret(c.env);
  if (!secret) {
    return c.json(
      { error: "Server configuration error: SESSION_SECRET is not set." },
      500,
    );
  }

  const token = getCookie(c, ADMIN_SESSION_COOKIE);
  if (!token) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const session: SessionPayload | null = await verifySessionToken(
    token,
    secret,
  );
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("admin", {
    id: session.sub,
    name: session.name,
    email: session.email,
    role: session.role,
  });

  await next();
};

export const requireOwner: MiddlewareHandler<{
  Bindings: Env;
  Variables: AppVariables;
}> = async (c, next) => {
  const admin = c.get("admin");
  if (!admin) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  if (admin.role !== "owner") {
    return c.json({ error: "Forbidden: owner access required." }, 403);
  }
  await next();
};
