import { Hono } from "hono";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import {
  customers,
  orderItems,
  orderStatusLog,
  orders,
  productImages,
  products,
  settings,
} from "../db/schema";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const ordersAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

// CSV export (must be before /orders/:id)
ordersAdminRouter.get("/orders/export", async (c) => {
  const from = c.req.query("from")?.trim() ?? "";
  const to = c.req.query("to")?.trim() ?? "";
  const db = createDb(c.env.DB);
  const rows = await db
    .select({ order: orders, customerName: customers.name, customerPhone: customers.phone })
    .from(orders)
    .innerJoin(customers, eq(orders.customerId, customers.id))
    .orderBy(desc(orders.createdAt));

  const filtered = rows.filter((r) => {
    const date = r.order.createdAt.slice(0, 10);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  });

  const lines = [
    "order_number,date,customer,phone,status,payment_method,payment_status,total_rupees",
    ...filtered.map((r) =>
      [
        r.order.orderNumber,
        r.order.createdAt.slice(0, 10),
        r.customerName,
        r.customerPhone,
        r.order.status,
        r.order.paymentMethod,
        r.order.paymentStatus,
        String(r.order.total / 100),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="orders.csv"',
    },
  });
});

// POST /api/admin/orders (manual in-shop order creation)
ordersAdminRouter.post("/orders", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      name: z.string().trim().min(2),
      phone: z.string().trim().min(10).max(15),
      paymentMethod: z.enum(["cod", "pay_at_shop"]).default("pay_at_shop"),
      paymentStatus: z.enum(["unpaid", "paid"]).default("paid"),
      notes: z.string().trim().max(500).optional(),
      items: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(1) })).min(1),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid order" }, 400);
    }

    const d = parsed.data;
    const db = createDb(c.env.DB);
    const dbProducts = await db
      .select()
      .from(products)
      .where(inArray(products.id, d.items.map((i) => i.productId)));
    const pMap = new Map(dbProducts.map((p) => [p.id, p]));

    let subtotal = 0;
    const lineItems: Array<{ product: typeof products.$inferSelect; qty: number }> = [];
    for (const reqItem of d.items) {
      const p = pMap.get(reqItem.productId);
      if (!p) return c.json({ error: "Product not found." }, 400);
      if (p.stock < reqItem.qty) return c.json({ error: `Insufficient stock for ${p.title}.` }, 400);
      subtotal += p.price * reqItem.qty;
      lineItems.push({ product: p, qty: reqItem.qty });
    }

    const bizRows = await db.select().from(settings).where(eq(settings.key, "business")).limit(1);
    let prefix = "ORD-";
    if (bizRows[0]?.value) {
      try {
        const biz = JSON.parse(bizRows[0].value) as { order_prefix?: string };
        if (biz.order_prefix?.trim()) prefix = biz.order_prefix.trim();
      } catch {
        prefix = "ORD-";
      }
    }

    const now = new Date().toISOString();
    const existingCust = await db.select().from(customers).where(eq(customers.phone, d.phone)).limit(1);
    const customerId = existingCust[0]?.id ?? crypto.randomUUID();
    const orderId = crypto.randomUUID();
    const orderNumber = `${prefix}${Date.now().toString().slice(-4)}${Math.floor(100 + Math.random() * 900)}`;

    const batch: D1PreparedStatement[] = [];
    if (!existingCust[0]) {
      batch.push(
        c.env.DB.prepare(
          "INSERT INTO customers (id, name, phone, created_at) VALUES (?, ?, ?, ?)",
        ).bind(customerId, d.name, d.phone, now),
      );
    }
    batch.push(
      c.env.DB.prepare(
        "INSERT INTO orders (id, order_number, customer_id, status, payment_method, payment_status, subtotal, discount, total, notes, created_at) VALUES (?, ?, ?, 'confirmed', ?, ?, ?, 0, ?, ?, ?)",
      ).bind(orderId, orderNumber, customerId, d.paymentMethod, d.paymentStatus, subtotal, subtotal, d.notes || null, now),
      c.env.DB.prepare(
        "INSERT INTO order_status_log (id, order_id, status, note, created_at) VALUES (?, ?, 'confirmed', 'In-shop manual order', ?)",
      ).bind(crypto.randomUUID(), orderId, now),
    );

    for (const item of lineItems) {
      batch.push(
        c.env.DB.prepare(
          "INSERT INTO order_items (id, order_id, product_id, title_snapshot, price, qty) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(crypto.randomUUID(), orderId, item.product.id, item.product.title, item.product.price, item.qty),
      );
      const newStock = Math.max(0, item.product.stock - item.qty);
      const markSold = item.product.type === "preowned_phone" && newStock === 0;
      batch.push(
        c.env.DB.prepare(
          markSold
            ? "UPDATE products SET stock = ?, status = 'sold', updated_at = ? WHERE id = ?"
            : "UPDATE products SET stock = ?, updated_at = ? WHERE id = ?",
        ).bind(newStock, now, item.product.id),
      );
    }

    await c.env.DB.batch(batch);
    return c.json({ id: orderId, orderNumber }, 201);
  } catch (err) {
    console.error("POST /api/admin/orders error:", err);
    return c.json({ error: "Failed to create order." }, 500);
  }
});

// GET /api/admin/orders
ordersAdminRouter.get("/orders", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const statusFilter = c.req.query("status")?.trim();
    const search = c.req.query("search")?.trim().toLowerCase();
    const paymentMethod = c.req.query("paymentMethod")?.trim();
    const paymentStatus = c.req.query("paymentStatus")?.trim();
    const from = c.req.query("from")?.trim() ?? "";
    const to = c.req.query("to")?.trim() ?? "";

    const allRows = await db
      .select({
        order: orders,
        customerName: customers.name,
        customerPhone: customers.phone,
      })
      .from(orders)
      .innerJoin(customers, eq(orders.customerId, customers.id))
      .orderBy(desc(orders.createdAt));

    const counts: Record<string, number> = { all: allRows.length };
    for (const s of ORDER_STATUSES) counts[s] = 0;
    for (const row of allRows) {
      counts[row.order.status] = (counts[row.order.status] ?? 0) + 1;
    }

    const filtered = allRows.filter((row) => {
      if (statusFilter && statusFilter !== "all" && row.order.status !== statusFilter) {
        return false;
      }
      if (paymentMethod && row.order.paymentMethod !== paymentMethod) return false;
      if (paymentStatus && row.order.paymentStatus !== paymentStatus) return false;
      const orderDate = row.order.createdAt.slice(0, 10);
      if (from && orderDate < from) return false;
      if (to && orderDate > to) return false;
      if (search) {
        const hay = `${row.order.orderNumber} ${row.customerName} ${row.customerPhone}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return c.json(
      {
        items: filtered.map((r) => ({
          ...r.order,
          customerName: r.customerName,
          customerPhone: r.customerPhone,
        })),
        counts,
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/orders error:", err);
    return c.json({ error: "Failed to load orders." }, 500);
  }
});

// GET /api/admin/orders/:id
ordersAdminRouter.get("/orders/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const orderRows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    const order = orderRows[0];
    if (!order) return c.json({ error: "Order not found." }, 404);

    const [custRows, items, logs, tplRows] = await Promise.all([
      db.select().from(customers).where(eq(customers.id, order.customerId)).limit(1),
      db.select().from(orderItems).where(eq(orderItems.orderId, id)),
      db.select().from(orderStatusLog).where(eq(orderStatusLog.orderId, id)).orderBy(desc(orderStatusLog.createdAt)),
      db.select().from(settings).where(eq(settings.key, "order_templates")).limit(1),
    ]);

    const productIds = items.map((i) => i.productId).filter((x): x is string => Boolean(x));
    const thumbMap = new Map<string, string>();
    if (productIds.length > 0) {
      const imgs = await db
        .select()
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.sortOrder));
      for (const img of imgs) {
        if (!thumbMap.has(img.productId)) thumbMap.set(img.productId, `/media/${img.r2Key}`);
      }
    }

    let templates: Record<string, string> = {};
    if (tplRows[0]?.value) {
      try {
        templates = JSON.parse(tplRows[0].value) as Record<string, string>;
      } catch {
        templates = {};
      }
    }

    return c.json(
      {
        order,
        customer: custRows[0] ?? null,
        items: items.map((i) => ({
          ...i,
          thumbnailUrl: i.productId ? (thumbMap.get(i.productId) ?? null) : null,
        })),
        logs,
        templates,
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/orders/:id error:", err);
    return c.json({ error: "Failed to load order." }, 500);
  }
});

// PUT /api/admin/orders/:id (atomic cancel restores stock & reactivates sold phones)
ordersAdminRouter.put("/orders/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const existingRows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) return c.json({ error: "Order not found." }, 404);

    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      status: z.enum(ORDER_STATUSES).optional(),
      paymentStatus: z.enum(["unpaid", "paid", "refunded"]).optional(),
      notes: z.string().trim().max(1000).optional().nullable(),
      logNote: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const nextStatus = d.status ?? existing.status;

    const batch: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "UPDATE orders SET status = ?, payment_status = ?, notes = ? WHERE id = ?",
      ).bind(
        nextStatus,
        d.paymentStatus ?? existing.paymentStatus,
        d.notes !== undefined ? d.notes : existing.notes,
        id,
      ),
    ];

    if (d.status && d.status !== existing.status) {
      batch.push(
        c.env.DB.prepare(
          "INSERT INTO order_status_log (id, order_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)",
        ).bind(crypto.randomUUID(), id, d.status, d.logNote || null, now),
      );
    }

    // Restore stock when cancelling a previously non-cancelled order
    if (d.status === "cancelled" && existing.status !== "cancelled") {
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
      for (const item of items) {
        if (!item.productId) continue;
        batch.push(
          c.env.DB.prepare(
            "UPDATE products SET stock = stock + ?, status = CASE WHEN type = 'preowned_phone' AND status = 'sold' THEN 'active' ELSE status END, updated_at = ? WHERE id = ?",
          ).bind(item.qty, now, item.productId),
        );
      }
    }

    await c.env.DB.batch(batch);
    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("PUT /api/admin/orders/:id error:", err);
    return c.json({ error: "Failed to update order." }, 500);
  }
});
