import { eq } from "drizzle-orm";
import { createDb } from "../db";
import { settings } from "../db/schema";

export function applySecurityHeaders(headers: Headers, pathname: string): void {
  const isAdmin = pathname.startsWith("/admin");

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://checkout.razorpay.com https://*.razorpay.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "frame-src 'self' https://www.google.com https://maps.google.com https://challenges.cloudflare.com https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com",
    "connect-src 'self' https://challenges.cloudflare.com https://api.razorpay.com https://lumberjack.razorpay.com https://*.razorpay.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    isAdmin ? "frame-ancestors 'none'" : "frame-ancestors 'self'",
  ].join("; ");

  headers.set("Content-Security-Policy", csp);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  if (isAdmin) {
    headers.set("X-Frame-Options", "DENY");
  }
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function verifyTurnstileIfConfigured(
  d1: D1Database,
  token: string | undefined,
  remoteIp: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const db = createDb(d1);
    const rows = await db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, "security" as typeof settings.$inferSelect.key))
      .limit(1);

    const raw = rows[0]?.value;
    if (!raw) return { ok: true };

    const cfg = JSON.parse(raw) as {
      turnstile_secret_key?: string;
      turnstile_site_key?: string;
    };
    const secret = cfg.turnstile_secret_key?.trim() ?? "";
    const siteKey = cfg.turnstile_site_key?.trim() ?? "";
    if (!secret || !siteKey) {
      return { ok: true };
    }

    if (!token || !token.trim()) {
      return { ok: false, error: "Please complete the security check." };
    }

    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token.trim());
    if (remoteIp && remoteIp !== "unknown") {
      form.set("remoteip", remoteIp);
    }

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      },
    );
    const data = (await res.json().catch(() => ({}))) as { success?: boolean };
    if (!data.success) {
      return { ok: false, error: "Security check failed. Please try again." };
    }
    return { ok: true };
  } catch (err) {
    console.error("Turnstile verify error:", err);
    return { ok: false, error: "Security verification unavailable." };
  }
}
