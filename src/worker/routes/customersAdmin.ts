import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import { customers, orders, repairBookings } from "../db/schema";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const customersAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

// CSV export
customersAdminRouter.get("/customers/export", async (c) => {
  const from = c.req.query("from")?.trim() ?? "";
  const to = c.req.query("to")?.trim() ?? "";
  const db = createDb(c.env.DB);
  const rows = await db.select().from(customers).orderBy(desc(customers.createdAt));
  const filtered = rows.filter((r) => {
    const date = r.createdAt.slice(0, 10);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  });
  const lines = [
    "name,phone,email,address,city,pincode,created_at",
    ...filtered.map((r) =>
      [r.name, r.phone, r.email ?? "", r.address ?? "", r.city ?? "", r.pincode ?? "", r.createdAt.slice(0, 10)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="customers.csv"',
    },
  });
});

// GET /api/admin/customers
customersAdminRouter.get("/customers", async (c) => {
  try {
    const search = c.req.query("search")?.trim().toLowerCase();
    const db = createDb(c.env.DB);
    const [custRows, orderRows, repairRows] = await Promise.all([
      db.select().from(customers).orderBy(desc(customers.createdAt)),
      db.select({ customerId: orders.customerId, total: orders.total, status: orders.status, createdAt: orders.createdAt }).from(orders),
      db.select({ customerId: repairBookings.customerId, createdAt: repairBookings.createdAt }).from(repairBookings),
    ]);

    const orderCount = new Map<string, number>();
    const totalSpent = new Map<string, number>();
    const lastVisit = new Map<string, string>();
    for (const o of orderRows) {
      orderCount.set(o.customerId, (orderCount.get(o.customerId) ?? 0) + 1);
      if (o.status !== "cancelled") {
        totalSpent.set(o.customerId, (totalSpent.get(o.customerId) ?? 0) + o.total);
      }
      const prev = lastVisit.get(o.customerId);
      if (!prev || o.createdAt > prev) lastVisit.set(o.customerId, o.createdAt);
    }

    const repairCount = new Map<string, number>();
    for (const r of repairRows) {
      repairCount.set(r.customerId, (repairCount.get(r.customerId) ?? 0) + 1);
      const prev = lastVisit.get(r.customerId);
      if (!prev || r.createdAt > prev) lastVisit.set(r.customerId, r.createdAt);
    }

    const items = custRows
      .filter((cust) => {
        if (!search) return true;
        return `${cust.name} ${cust.phone} ${cust.email ?? ""}`.toLowerCase().includes(search);
      })
      .map((cust) => ({
        ...cust,
        totalOrders: orderCount.get(cust.id) ?? 0,
        totalRepairs: repairCount.get(cust.id) ?? 0,
        totalSpent: totalSpent.get(cust.id) ?? 0,
        lastVisit: lastVisit.get(cust.id) ?? cust.createdAt,
      }));

    return c.json({ items }, 200);
  } catch (err) {
    console.error("GET /api/admin/customers error:", err);
    return c.json({ error: "Failed to load customers." }, 500);
  }
});

// GET /api/admin/customers/:id
customersAdminRouter.get("/customers/:id", async (c) => {
  const id = c.req.param("id");
  const db = createDb(c.env.DB);
  const custRows = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!custRows[0]) return c.json({ error: "Customer not found." }, 404);

  const [custOrders, custRepairs] = await Promise.all([
    db.select().from(orders).where(eq(orders.customerId, id)).orderBy(desc(orders.createdAt)),
    db.select().from(repairBookings).where(eq(repairBookings.customerId, id)).orderBy(desc(repairBookings.createdAt)),
  ]);

  return c.json({ customer: custRows[0], orders: custOrders, repairs: custRepairs }, 200);
});

// PUT /api/admin/customers/:id
customersAdminRouter.put("/customers/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().optional().or(z.literal("")),
    address: z.string().trim().max(500).optional(),
    city: z.string().trim().max(100).optional(),
    pincode: z.string().trim().max(10).optional(),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
  }
  const db = createDb(c.env.DB);
  await db
    .update(customers)
    .set({
      name: parsed.data.name,
      email: parsed.data.email || null,
      address: parsed.data.address || null,
      city: parsed.data.city || null,
      pincode: parsed.data.pincode || null,
    })
    .where(eq(customers.id, id));
  return c.json({ ok: true }, 200);
});
