import { Hono } from "hono";
import { and, eq, lt, sql } from "drizzle-orm";
import { createDb } from "../db";
import {
  customers,
  orderItems,
  orders,
  orderStatusLog,
  products,
  settings,
} from "../db/schema";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const razorpayPublicRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

export const razorpayAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

function hasRazorpayKeys(env: Env): boolean {
  return Boolean(
    env.RAZORPAY_KEY_ID?.trim() &&
      env.RAZORPAY_KEY_SECRET?.trim() &&
      env.RAZORPAY_WEBHOOK_SECRET?.trim(),
  );
}

async function getPaymentSettings(env: Env): Promise<{
  enable_online: boolean;
  enable_cod: boolean;
}> {
  const db = createDb(env.DB);
  const rows = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, "payments" as typeof settings.$inferSelect.key))
    .limit(1);
  if (!rows[0]?.value) return { enable_online: false, enable_cod: true };
  try {
    const parsed = JSON.parse(rows[0].value) as {
      enable_online?: boolean;
      enable_cod?: boolean;
    };
    return {
      enable_online: Boolean(parsed.enable_online),
      enable_cod: parsed.enable_cod !== false,
    };
  } catch {
    return { enable_online: false, enable_cod: true };
  }
}

async function isRazorpayEnabled(env: Env): Promise<boolean> {
  if (!hasRazorpayKeys(env)) return false;
  const cfg = await getPaymentSettings(env);
  return cfg.enable_online;
}

async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Public config (never exposes secret)
razorpayPublicRouter.get("/payments/razorpay/config", async (c) => {
  const keysConfigured = hasRazorpayKeys(c.env);
  const enabled = await isRazorpayEnabled(c.env);
  return c.json({
    keysConfigured,
    enabled,
    keyId: enabled ? (c.env.RAZORPAY_KEY_ID ?? "") : "",
  });
});

// Public payment config for checkout & /track
razorpayPublicRouter.get("/public/payment-config", async (c) => {
  const cfg = await getPaymentSettings(c.env);
  const razorpayEnabled = hasRazorpayKeys(c.env) && cfg.enable_online;
  return c.json({
    razorpayEnabled,
    codEnabled: razorpayEnabled ? cfg.enable_cod : true,
    keyId: razorpayEnabled ? (c.env.RAZORPAY_KEY_ID?.trim() ?? "") : "",
  });
});

// Owner-only Settings > Payments
razorpayAdminRouter.get("/settings/payments", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  const cfg = await getPaymentSettings(c.env);
  const keyId = c.env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keyIdConfigured = Boolean(keyId);
  const keySecretConfigured = Boolean(c.env.RAZORPAY_KEY_SECRET?.trim());
  const webhookSecretConfigured = Boolean(
    c.env.RAZORPAY_WEBHOOK_SECRET?.trim(),
  );
  const mode = keyId.startsWith("rzp_live_")
    ? "live"
    : keyId.startsWith("rzp_test_")
      ? "test"
      : "unconfigured";

  return c.json({
    enable_online: cfg.enable_online,
    enable_cod: cfg.enable_cod,
    mode,
    keyIdConfigured,
    keySecretConfigured,
    webhookSecretConfigured,
    allKeysConfigured:
      keyIdConfigured && keySecretConfigured && webhookSecretConfigured,
  });
});

razorpayAdminRouter.put("/settings/payments", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  const body = (await c.req.json().catch(() => null)) as {
    enable_online?: boolean;
    enable_cod?: boolean;
  } | null;

  const enableOnline = Boolean(body?.enable_online);
  const enableCod = body?.enable_cod !== false;

  if (enableOnline && !hasRazorpayKeys(c.env)) {
    return c.json(
      {
        error:
          "Cannot enable Razorpay: add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in Cloudflare Worker secrets first.",
      },
      400,
    );
  }
  if (!enableOnline && !enableCod) {
    return c.json(
      { error: "At least one payment method must stay enabled." },
      400,
    );
  }

  const value = JSON.stringify({
    enable_online: enableOnline,
    enable_cod: enableCod,
  });

  await c.env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('payments', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(value)
    .run();

  return c.json({ ok: true, enable_online: enableOnline, enable_cod: enableCod });
});

// Create Razorpay order (for cart checkout)
razorpayPublicRouter.post("/payments/razorpay/order", async (c) => {
  try {
    if (!(await isRazorpayEnabled(c.env))) {
      return c.json({ error: "Online payments are not enabled." }, 400);
    }

    const body = (await c.req.json().catch(() => null)) as {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
      city?: string;
      pincode?: string;
      items?: Array<{ productId: string; qty: number }>;
    } | null;

    const name = body?.name?.trim() ?? "";
    const phone = body?.phone?.trim() ?? "";
    const items = Array.isArray(body?.items) ? body.items : [];
    if (!name || !phone || items.length === 0) {
      return c.json({ error: "Name, phone, and items are required." }, 400);
    }

    const db = createDb(c.env.DB);
    let totalPaise = 0;
    const resolvedItems: Array<{
      productId: string;
      title: string;
      price: number;
      qty: number;
    }> = [];

    for (const line of items) {
      const qty = Math.max(1, Math.floor(Number(line.qty) || 0));
      const pRows = await db
        .select()
        .from(products)
        .where(and(eq(products.id, line.productId), eq(products.status, "active")))
        .limit(1);
      const product = pRows[0];
      if (!product) {
        return c.json({ error: "One or more products are unavailable." }, 400);
      }
      if (product.stock < qty) {
        return c.json({ error: `Insufficient stock for ${product.title}.` }, 400);
      }
      totalPaise += product.price * qty;
      resolvedItems.push({
        productId: product.id,
        title: product.title,
        price: product.price,
        qty,
      });
    }

    if (totalPaise <= 0) {
      return c.json({ error: "Invalid order total." }, 400);
    }

    const auth = btoa(
      `${c.env.RAZORPAY_KEY_ID}:${c.env.RAZORPAY_KEY_SECRET}`,
    );
    const rzRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: totalPaise,
        currency: "INR",
        receipt: `ord_${Date.now()}`,
      }),
    });
    const rzData = (await rzRes.json().catch(() => ({}))) as {
      id?: string;
      error?: { description?: string };
    };
    if (!rzRes.ok || !rzData.id) {
      return c.json(
        { error: rzData.error?.description ?? "Razorpay order creation failed." },
        502,
      );
    }

    // Upsert customer
    let customerId: string;
    const existingCust = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.phone, phone))
      .limit(1);
    if (existingCust[0]) {
      customerId = existingCust[0].id;
    } else {
      customerId = crypto.randomUUID();
      await db.insert(customers).values({
        id: customerId,
        name,
        phone,
        email: body?.email?.trim() || null,
        address: body?.address?.trim() || null,
        city: body?.city?.trim() || null,
        pincode: body?.pincode?.trim() || null,
      });
    }

    const orderId = crypto.randomUUID();
    const orderNumber = `ORD-${String(Date.now()).slice(-6)}`;
    const now = new Date().toISOString();

    await db.insert(orders).values({
      id: orderId,
      orderNumber,
      customerId,
      status: "pending",
      paymentMethod: "razorpay",
      paymentStatus: "unpaid",
      subtotal: totalPaise,
      discount: 0,
      total: totalPaise,
      createdAt: now,
    });

    await c.env.DB.prepare(
      "UPDATE orders SET razorpay_order_id = ? WHERE id = ?",
    )
      .bind(rzData.id, orderId)
      .run();

    for (const line of resolvedItems) {
      await db.insert(orderItems).values({
        id: crypto.randomUUID(),
        orderId,
        productId: line.productId,
        titleSnapshot: line.title,
        price: line.price,
        qty: line.qty,
      });
      await db
        .update(products)
        .set({ stock: sql`${products.stock} - ${line.qty}` })
        .where(eq(products.id, line.productId));
    }

    await c.env.DB.prepare(
      "INSERT INTO payments (id, order_id, razorpay_order_id, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(crypto.randomUUID(), orderId, rzData.id, totalPaise, "created", now)
      .run();

    return c.json(
      {
        orderId,
        orderNumber,
        razorpayOrderId: rzData.id,
        amount: totalPaise,
        currency: "INR",
        keyId: c.env.RAZORPAY_KEY_ID,
      },
      201,
    );
  } catch (err) {
    console.error("POST /api/payments/razorpay/order error:", err);
    return c.json({ error: "Failed to initiate payment." }, 500);
  }
});

// Verify payment signature from checkout
razorpayPublicRouter.post("/payments/razorpay/verify", async (c) => {
  try {
    const secret = c.env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return c.json({ error: "Razorpay is not configured." }, 500);
    }

    const body = (await c.req.json().catch(() => null)) as {
      orderId?: string;
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    } | null;

    const rzOrderId = body?.razorpay_order_id?.trim() ?? "";
    const rzPaymentId = body?.razorpay_payment_id?.trim() ?? "";
    const rzSignature = body?.razorpay_signature?.trim() ?? "";

    if (!rzOrderId || !rzPaymentId || !rzSignature) {
      return c.json({ error: "Missing payment verification fields." }, 400);
    }

    const expected = await hmacSha256Hex(`${rzOrderId}|${rzPaymentId}`, secret);
    if (!timingSafeEqualHex(expected, rzSignature)) {
      return c.json({ error: "Invalid payment signature." }, 400);
    }

    const row = await c.env.DB.prepare(
      "SELECT id, order_number FROM orders WHERE razorpay_order_id = ? LIMIT 1",
    )
      .bind(rzOrderId)
      .first<{ id: string; order_number: string }>();

    if (!row) {
      return c.json({ error: "Order not found." }, 404);
    }

    const now = new Date().toISOString();
    await c.env.DB.prepare(
      "UPDATE orders SET status = 'confirmed', payment_status = 'paid', razorpay_payment_id = ?, updated_at = ? WHERE id = ?",
    )
      .bind(rzPaymentId, now, row.id)
      .run();

    const db = createDb(c.env.DB);
    await db.insert(orderStatusLog).values({
      id: crypto.randomUUID(),
      orderId: row.id,
      status: "confirmed",
      note: `Razorpay payment captured (${rzPaymentId})`,
      createdAt: now,
    });

    await c.env.DB.prepare(
      "UPDATE payments SET razorpay_payment_id = ?, status = 'captured' WHERE razorpay_order_id = ?",
    )
      .bind(rzPaymentId, rzOrderId)
      .run();

    return c.json({ ok: true, orderNumber: row.order_number }, 200);
  } catch (err) {
    console.error("POST /api/payments/razorpay/verify error:", err);
    return c.json({ error: "Verification failed." }, 500);
  }
});

// Create Razorpay order for a repair booking balance
razorpayPublicRouter.post("/payments/razorpay/repair-order", async (c) => {
  try {
    if (!(await isRazorpayEnabled(c.env))) {
      return c.json({ error: "Online payments are not enabled." }, 400);
    }

    const body = (await c.req.json().catch(() => null)) as {
      bookingCode?: string;
    } | null;
    const bookingCode = body?.bookingCode?.trim().toUpperCase() ?? "";
    if (!bookingCode) {
      return c.json({ error: "Booking code is required." }, 400);
    }

    const booking = await c.env.DB.prepare(
      "SELECT id, booking_code, quoted_price, final_price, advance_paid FROM repair_bookings WHERE UPPER(booking_code) = ? LIMIT 1",
    )
      .bind(bookingCode)
      .first<{
        id: string;
        booking_code: string;
        quoted_price: number | null;
        final_price: number | null;
        advance_paid: number;
      }>();

    if (!booking) {
      return c.json({ error: "Repair booking not found." }, 404);
    }

    const totalPaise = booking.final_price ?? booking.quoted_price ?? 0;
    const balancePaise = Math.max(0, totalPaise - (booking.advance_paid ?? 0));
    if (balancePaise <= 0) {
      return c.json({ error: "No balance due for this repair." }, 400);
    }

    const auth = btoa(`${c.env.RAZORPAY_KEY_ID}:${c.env.RAZORPAY_KEY_SECRET}`);
    const rzRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: balancePaise,
        currency: "INR",
        receipt: `rep_${booking.booking_code}`,
      }),
    });
    const rzData = (await rzRes.json().catch(() => ({}))) as {
      id?: string;
      error?: { description?: string };
    };
    if (!rzRes.ok || !rzData.id) {
      return c.json(
        { error: rzData.error?.description ?? "Razorpay order creation failed." },
        502,
      );
    }

    const now = new Date().toISOString();
    await c.env.DB.prepare(
      "INSERT INTO payments (id, repair_id, razorpay_order_id, amount, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(crypto.randomUUID(), booking.id, rzData.id, balancePaise, "created", now)
      .run();

    return c.json(
      {
        repairId: booking.id,
        bookingCode: booking.booking_code,
        razorpayOrderId: rzData.id,
        amount: balancePaise,
        currency: "INR",
        keyId: c.env.RAZORPAY_KEY_ID,
      },
      201,
    );
  } catch (err) {
    console.error("POST /api/payments/razorpay/repair-order error:", err);
    return c.json({ error: "Failed to initiate repair payment." }, 500);
  }
});

// Verify Razorpay payment for a repair booking balance
razorpayPublicRouter.post("/payments/razorpay/repair-verify", async (c) => {
  try {
    const secret = c.env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return c.json({ error: "Razorpay is not configured." }, 500);
    }

    const body = (await c.req.json().catch(() => null)) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    } | null;

    const rzOrderId = body?.razorpay_order_id?.trim() ?? "";
    const rzPaymentId = body?.razorpay_payment_id?.trim() ?? "";
    const rzSignature = body?.razorpay_signature?.trim() ?? "";

    if (!rzOrderId || !rzPaymentId || !rzSignature) {
      return c.json({ error: "Missing payment verification fields." }, 400);
    }

    const expected = await hmacSha256Hex(`${rzOrderId}|${rzPaymentId}`, secret);
    if (!timingSafeEqualHex(expected, rzSignature)) {
      return c.json({ error: "Invalid payment signature." }, 400);
    }

    const paymentRow = await c.env.DB.prepare(
      "SELECT id, repair_id, amount, status FROM payments WHERE razorpay_order_id = ? AND repair_id IS NOT NULL LIMIT 1",
    )
      .bind(rzOrderId)
      .first<{ id: string; repair_id: string; amount: number; status: string }>();

    if (!paymentRow) {
      return c.json({ error: "Repair payment record not found." }, 404);
    }

    if (paymentRow.status !== "captured") {
      const now = new Date().toISOString();
      await c.env.DB.prepare(
        "UPDATE payments SET razorpay_payment_id = ?, status = 'captured' WHERE id = ?",
      )
        .bind(rzPaymentId, paymentRow.id)
        .run();

      await c.env.DB.prepare(
        "UPDATE repair_bookings SET advance_paid = COALESCE(advance_paid, 0) + ?, updated_at = ? WHERE id = ?",
      )
        .bind(paymentRow.amount, now, paymentRow.repair_id)
        .run();

      const booking = await c.env.DB.prepare(
        "SELECT status FROM repair_bookings WHERE id = ? LIMIT 1",
      )
        .bind(paymentRow.repair_id)
        .first<{ status: string }>();

      await c.env.DB.prepare(
        "INSERT INTO repair_status_log (id, booking_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)",
      )
        .bind(
          crypto.randomUUID(),
          paymentRow.repair_id,
          booking?.status ?? "ready",
          `Online balance payment captured (${rzPaymentId})`,
          now,
        )
        .run();
    }

    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("POST /api/payments/razorpay/repair-verify error:", err);
    return c.json({ error: "Repair payment verification failed." }, 500);
  }
});

// Razorpay Webhook (idempotent by event id)
razorpayPublicRouter.post("/payments/razorpay/webhook", async (c) => {
  const webhookSecret = c.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return c.json({ error: "Webhook secret not configured." }, 500);
  }

  const rawBody = await c.req.text();
  const signature = c.req.header("x-razorpay-signature")?.trim() ?? "";
  const expected = await hmacSha256Hex(rawBody, webhookSecret);
  if (!signature || !timingSafeEqualHex(expected, signature)) {
    return c.json({ error: "Invalid webhook signature." }, 400);
  }

  const event = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          status?: string;
        };
      };
      refund?: {
        entity?: {
          payment_id?: string;
          amount?: number;
        };
      };
    };
  };

  const eventId =
    c.req.header("x-razorpay-event-id")?.trim() ||
    `${event.event ?? "evt"}_${Date.now()}`;
  const paymentEntity = event.payload?.payment?.entity;
  const rzOrderId = paymentEntity?.order_id ?? "";
  const rzPaymentId = paymentEntity?.id ?? "";
  const amount = paymentEntity?.amount ?? 0;
  const now = new Date().toISOString();

  // Record idempotently
  try {
    await c.env.DB.prepare(
      "INSERT INTO payments (id, razorpay_order_id, razorpay_payment_id, amount, status, event_id, raw_event, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(
        crypto.randomUUID(),
        rzOrderId,
        rzPaymentId || null,
        amount,
        event.event ?? "unknown",
        eventId,
        rawBody.slice(0, 4000),
        now,
      )
      .run();
  } catch {
    // Duplicate event_id -> already processed
    return c.json({ ok: true, duplicate: true }, 200);
  }

  if (
    (event.event === "payment.captured" || event.event === "order.paid") &&
    rzOrderId
  ) {
    await c.env.DB.prepare(
      "UPDATE orders SET status = 'confirmed', payment_status = 'paid', razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id), updated_at = ? WHERE razorpay_order_id = ?",
    )
      .bind(rzPaymentId, now, rzOrderId)
      .run();

    // Also update repair booking balance if this Razorpay order is linked to a repair
    const repPay = await c.env.DB.prepare(
      "SELECT id, repair_id, amount, status FROM payments WHERE razorpay_order_id = ? AND repair_id IS NOT NULL ORDER BY created_at ASC LIMIT 1",
    )
      .bind(rzOrderId)
      .first<{ id: string; repair_id: string; amount: number; status: string }>();

    if (repPay && repPay.status !== "captured") {
      await c.env.DB.prepare(
        "UPDATE payments SET razorpay_payment_id = ?, status = 'captured' WHERE id = ?",
      )
        .bind(rzPaymentId, repPay.id)
        .run();
      await c.env.DB.prepare(
        "UPDATE repair_bookings SET advance_paid = COALESCE(advance_paid, 0) + ?, updated_at = ? WHERE id = ?",
      )
        .bind(repPay.amount, now, repPay.repair_id)
        .run();
    }
  } else if (event.event === "payment.failed" && rzOrderId) {
    await c.env.DB.prepare(
      "UPDATE orders SET payment_status = 'unpaid', updated_at = ? WHERE razorpay_order_id = ? AND payment_status != 'paid'",
    )
      .bind(now, rzOrderId)
      .run();
  } else if (event.event === "refund.processed") {
    const refundPayId = event.payload?.refund?.entity?.payment_id ?? "";
    if (refundPayId) {
      await c.env.DB.prepare(
        "UPDATE orders SET payment_status = 'refunded', updated_at = ? WHERE razorpay_payment_id = ?",
      )
        .bind(now, refundPayId)
        .run();
    }
  }

  return c.json({ ok: true }, 200);
});

// Owner-only Refund endpoint
razorpayAdminRouter.post("/orders/:id/refund", async (c) => {
  const admin = c.get("admin");
  if (admin.role !== "owner") {
    return c.json({ error: "Owner access required." }, 403);
  }
  if (!hasRazorpayKeys(c.env)) {
    return c.json({ error: "Razorpay keys are not configured." }, 400);
  }

  const orderId = c.req.param("id");
  const body = (await c.req.json().catch(() => null)) as {
    amountPaise?: number;
  } | null;

  const row = await c.env.DB.prepare(
    "SELECT id, total, razorpay_payment_id FROM orders WHERE id = ? LIMIT 1",
  )
    .bind(orderId)
    .first<{ id: string; total: number; razorpay_payment_id: string | null }>();

  if (!row || !row.razorpay_payment_id) {
    return c.json({ error: "No Razorpay payment found for this order." }, 400);
  }

  const refundAmount =
    body?.amountPaise && body.amountPaise > 0
      ? Math.min(body.amountPaise, row.total)
      : row.total;

  const auth = btoa(`${c.env.RAZORPAY_KEY_ID}:${c.env.RAZORPAY_KEY_SECRET}`);
  const rzRes = await fetch(
    `https://api.razorpay.com/v1/payments/${row.razorpay_payment_id}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: refundAmount }),
    },
  );
  const rzData = (await rzRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { description?: string };
  };
  if (!rzRes.ok) {
    return c.json(
      { error: rzData.error?.description ?? "Refund request failed." },
      502,
    );
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    "UPDATE orders SET payment_status = 'refunded', updated_at = ? WHERE id = ?",
  )
    .bind(now, row.id)
    .run();

  const db = createDb(c.env.DB);
  await db.insert(orderStatusLog).values({
    id: crypto.randomUUID(),
    orderId: row.id,
    status: "cancelled",
    note: `Refunded ${refundAmount} paise (${rzData.id ?? "razorpay"})`,
    createdAt: now,
  });

  return c.json({ ok: true, refundId: rzData.id }, 200);
});

// Cron helper: release stock for razorpay orders still unpaid after 15 minutes
export async function releaseExpiredRazorpayOrders(env: Env): Promise<number> {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const db = createDb(env.DB);

  const expired = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.paymentMethod, "razorpay"),
        eq(orders.paymentStatus, "unpaid"),
        eq(orders.status, "pending"),
        lt(orders.createdAt, cutoff),
      ),
    );

  for (const ord of expired) {
    const lines = await db
      .select({ productId: orderItems.productId, qty: orderItems.qty })
      .from(orderItems)
      .where(eq(orderItems.orderId, ord.id));

    for (const line of lines) {
      if (line.productId) {
        await db
          .update(products)
          .set({ stock: sql`${products.stock} + ${line.qty}` })
          .where(eq(products.id, line.productId));
      }
    }

    await db
      .update(orders)
      .set({ status: "cancelled" })
      .where(eq(orders.id, ord.id));

    await db.insert(orderStatusLog).values({
      id: crypto.randomUUID(),
      orderId: ord.id,
      status: "cancelled",
      note: "Auto-cancelled: Razorpay payment expired after 15 minutes; stock restored.",
      createdAt: new Date().toISOString(),
    });
  }

  return expired.length;
}
