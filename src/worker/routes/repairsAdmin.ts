import { Hono } from "hono";
import { asc, desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import {
  customers,
  repairBookings,
  repairServices,
  repairStatusLog,
  settings,
} from "../db/schema";
import { DEFAULT_REPAIR_SLOTS } from "./repairsPublic";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const repairsAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

const STATUS_VALUES = [
  "booked",
  "received",
  "diagnosing",
  "awaiting_approval",
  "repairing",
  "ready",
  "delivered",
  "cancelled",
] as const;

const ISSUE_VALUES = [
  "screen",
  "battery",
  "charging",
  "camera",
  "speaker",
  "water_damage",
  "software",
  "other",
] as const;

// CSV export for repair bookings (must be before /repairs/:id)
repairsAdminRouter.get("/repairs/export", async (c) => {
  const from = c.req.query("from")?.trim() ?? "";
  const to = c.req.query("to")?.trim() ?? "";
  const db = createDb(c.env.DB);
  const rows = await db
    .select({
      booking: repairBookings,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(repairBookings)
    .innerJoin(customers, eq(repairBookings.customerId, customers.id))
    .orderBy(desc(repairBookings.createdAt));

  const filtered = rows.filter((r) => {
    const date = r.booking.createdAt.slice(0, 10);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  });

  const lines = [
    "booking_code,date,customer,phone,brand,model,issue,service_type,status,quoted_rupees,final_rupees,advance_rupees",
    ...filtered.map((r) =>
      [
        r.booking.bookingCode,
        r.booking.createdAt.slice(0, 10),
        r.customerName,
        r.customerPhone,
        r.booking.brand,
        r.booking.model,
        r.booking.issue,
        r.booking.serviceType,
        r.booking.status,
        r.booking.quotedPrice != null ? String(r.booking.quotedPrice / 100) : "",
        r.booking.finalPrice != null ? String(r.booking.finalPrice / 100) : "",
        String((r.booking.advancePaid ?? 0) / 100),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="repairs.csv"',
    },
  });
});

// GET /api/admin/repairs/prices (must be before /repairs/:id)
repairsAdminRouter.get("/repairs/prices", async (c) => {
  try {
    const brand = c.req.query("brand")?.trim();
    const db = createDb(c.env.DB);
    const items = brand
      ? await db
          .select()
          .from(repairServices)
          .where(eq(repairServices.brand, brand))
          .orderBy(asc(repairServices.brand), asc(repairServices.model))
      : await db
          .select()
          .from(repairServices)
          .orderBy(asc(repairServices.brand), asc(repairServices.model));
    return c.json({ items }, 200);
  } catch (err) {
    console.error("GET /api/admin/repairs/prices error:", err);
    return c.json({ error: "Failed to load repair prices." }, 500);
  }
});

const priceSchema = z.object({
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  issue: z.enum(ISSUE_VALUES),
  priceFrom: z.number().int().min(0),
  priceTo: z.number().int().min(0),
  estTime: z.string().trim().min(1).max(80),
});

repairsAdminRouter.post("/repairs/prices", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const parsed = priceSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
    }
    const id = crypto.randomUUID();
    const db = createDb(c.env.DB);
    await db.insert(repairServices).values({ id, ...parsed.data });
    return c.json({ item: { id, ...parsed.data } }, 201);
  } catch (err) {
    console.error("POST /api/admin/repairs/prices error:", err);
    return c.json({ error: "Failed to create price entry." }, 500);
  }
});

repairsAdminRouter.put("/repairs/prices/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = priceSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
    }
    const db = createDb(c.env.DB);
    await db.update(repairServices).set(parsed.data).where(eq(repairServices.id, id));
    return c.json({ item: { id, ...parsed.data } }, 200);
  } catch (err) {
    console.error("PUT /api/admin/repairs/prices/:id error:", err);
    return c.json({ error: "Failed to update price entry." }, 500);
  }
});

repairsAdminRouter.delete("/repairs/prices/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    await db.delete(repairServices).where(eq(repairServices.id, id));
    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("DELETE /api/admin/repairs/prices/:id error:", err);
    return c.json({ error: "Failed to delete price entry." }, 500);
  }
});

// CSV export
repairsAdminRouter.get("/repairs/prices/export", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db
    .select()
    .from(repairServices)
    .orderBy(asc(repairServices.brand), asc(repairServices.model));
  const lines = [
    "brand,model,issue,price_from_rupees,price_to_rupees,est_time",
    ...rows.map((r) =>
      [
        r.brand,
        r.model,
        r.issue,
        String(r.priceFrom / 100),
        String(r.priceTo / 100),
        r.estTime,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="repair-prices.csv"',
    },
  });
});

// CSV import
repairsAdminRouter.post("/repairs/prices/import", async (c) => {
  try {
    const body = (await c.req.json().catch(() => null)) as { csv?: string } | null;
    const csv = body?.csv?.trim() ?? "";
    if (!csv) return c.json({ error: "CSV content is empty." }, 400);

    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const dataLines = lines[0]?.toLowerCase().includes("brand") ? lines.slice(1) : lines;
    const db = createDb(c.env.DB);
    let imported = 0;

    for (const line of dataLines) {
      const cols = line
        .split(",")
        .map((cell) => cell.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
      const [brand, model, issue, priceFromStr, priceToStr, estTime] = cols;
      if (!brand || !model || !issue) continue;
      if (!ISSUE_VALUES.includes(issue as (typeof ISSUE_VALUES)[number])) continue;

      const priceFrom = Math.round((Number.parseFloat(priceFromStr ?? "0") || 0) * 100);
      const priceTo = Math.round((Number.parseFloat(priceToStr ?? "0") || 0) * 100);

      await db.insert(repairServices).values({
        id: crypto.randomUUID(),
        brand,
        model,
        issue: issue as (typeof ISSUE_VALUES)[number],
        priceFrom,
        priceTo,
        estTime: estTime || "1–2 hours",
      });
      imported += 1;
    }

    return c.json({ ok: true, imported }, 200);
  } catch (err) {
    console.error("POST /api/admin/repairs/prices/import error:", err);
    return c.json({ error: "Failed to import CSV." }, 500);
  }
});

// GET/PUT /api/admin/repairs/slots
repairsAdminRouter.get("/repairs/slots", async (c) => {
  const db = createDb(c.env.DB);
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "repair_slots"))
    .limit(1);
  if (!rows[0]?.value) return c.json(DEFAULT_REPAIR_SLOTS, 200);
  try {
    return c.json(JSON.parse(rows[0].value), 200);
  } catch {
    return c.json(DEFAULT_REPAIR_SLOTS, 200);
  }
});

repairsAdminRouter.put("/repairs/slots", async (c) => {
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    working_days: z.array(z.number().int().min(0).max(6)),
    slots: z.array(z.string().trim().min(1)).min(1),
    max_per_slot: z.number().int().min(1).max(50),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid slots" }, 400);
  }
  const db = createDb(c.env.DB);
  const now = new Date().toISOString();
  await db
    .insert(settings)
    .values({ key: "repair_slots", value: JSON.stringify(parsed.data), updatedAt: now })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: JSON.stringify(parsed.data), updatedAt: now },
    });
  return c.json({ ok: true }, 200);
});

// GET /api/admin/repairs
repairsAdminRouter.get("/repairs", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const statusFilter = c.req.query("status")?.trim();
    const search = c.req.query("search")?.trim();
    const dateFilter = c.req.query("date")?.trim();

    const allRows = await db
      .select({
        booking: repairBookings,
        customerName: customers.name,
        customerPhone: customers.phone,
      })
      .from(repairBookings)
      .innerJoin(customers, eq(repairBookings.customerId, customers.id))
      .orderBy(desc(repairBookings.createdAt));

    const counts: Record<string, number> = { all: allRows.length };
    for (const s of STATUS_VALUES) counts[s] = 0;
    for (const row of allRows) {
      counts[row.booking.status] = (counts[row.booking.status] ?? 0) + 1;
    }

    const filtered = allRows.filter((row) => {
      if (statusFilter && statusFilter !== "all" && row.booking.status !== statusFilter) {
        return false;
      }
      if (dateFilter && row.booking.preferredDate !== dateFilter) {
        return false;
      }
      if (search) {
        const q = search.toLowerCase();
        const hay = [
          row.booking.bookingCode,
          row.customerName,
          row.customerPhone,
          row.booking.brand,
          row.booking.model,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return c.json(
      {
        items: filtered.map((r) => ({
          ...r.booking,
          customerName: r.customerName,
          customerPhone: r.customerPhone,
        })),
        counts,
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/repairs error:", err);
    return c.json({ error: "Failed to load repairs." }, 500);
  }
});

// POST /api/admin/repairs (manual walk-in booking)
repairsAdminRouter.post("/repairs", async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      name: z.string().trim().min(2),
      phone: z.string().trim().min(10).max(15),
      brand: z.string().trim().min(1),
      model: z.string().trim().min(1),
      issue: z.enum(ISSUE_VALUES),
      description: z.string().trim().optional(),
      quotedPrice: z.number().int().min(0).optional().nullable(),
      deviceColor: z.string().trim().optional(),
      devicePasswordNote: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
    }

    const d = parsed.data;
    const db = createDb(c.env.DB);
    const now = new Date().toISOString();
    const existingCust = await db
      .select()
      .from(customers)
      .where(or(eq(customers.phone, d.phone), like(customers.phone, `%${d.phone}`)))
      .limit(1);
    const customerId = existingCust[0]?.id ?? crypto.randomUUID();
    if (!existingCust[0]) {
      await db.insert(customers).values({
        id: customerId,
        name: d.name,
        phone: d.phone,
        createdAt: now,
      });
    }

    const bookingId = crypto.randomUUID();
    const bookingCode = `RPR-${Date.now().toString().slice(-4)}${Math.floor(100 + Math.random() * 900)}`;

    await db.insert(repairBookings).values({
      id: bookingId,
      bookingCode,
      customerId,
      brand: d.brand,
      model: d.model,
      issue: d.issue,
      description: d.description || null,
      serviceType: "walk_in",
      preferredDate: now.slice(0, 10),
      preferredSlot: "Walk-in",
      status: "received",
      quotedPrice: d.quotedPrice ?? null,
      deviceColor: d.deviceColor || null,
      devicePasswordNote: d.devicePasswordNote || null,
      advancePaid: 0,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(repairStatusLog).values({
      id: crypto.randomUUID(),
      bookingId,
      status: "received",
      note: "Walk-in booking created by admin.",
      createdAt: now,
    });

    return c.json({ id: bookingId, bookingCode }, 201);
  } catch (err) {
    console.error("POST /api/admin/repairs error:", err);
    return c.json({ error: "Failed to create walk-in booking." }, 500);
  }
});

// GET /api/admin/repairs/:id
repairsAdminRouter.get("/repairs/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const rows = await db
      .select()
      .from(repairBookings)
      .where(eq(repairBookings.id, id))
      .limit(1);
    const booking = rows[0];
    if (!booking) return c.json({ error: "Booking not found." }, 404);

    const [custRows, logs, tplRows] = await Promise.all([
      db.select().from(customers).where(eq(customers.id, booking.customerId)).limit(1),
      db
        .select()
        .from(repairStatusLog)
        .where(eq(repairStatusLog.bookingId, id))
        .orderBy(desc(repairStatusLog.createdAt)),
      db.select().from(settings).where(eq(settings.key, "repair_templates")).limit(1),
    ]);

    let templates: Record<string, string> = {};
    if (tplRows[0]?.value) {
      try {
        templates = JSON.parse(tplRows[0].value) as Record<string, string>;
      } catch {
        templates = {};
      }
    }

    return c.json(
      { booking, customer: custRows[0] ?? null, logs, templates },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/repairs/:id error:", err);
    return c.json({ error: "Failed to load booking." }, 500);
  }
});

// PUT /api/admin/repairs/:id
repairsAdminRouter.put("/repairs/:id", async (c) => {
  try {
    const id = c.req.param("id");
    const db = createDb(c.env.DB);
    const existingRows = await db
      .select()
      .from(repairBookings)
      .where(eq(repairBookings.id, id))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return c.json({ error: "Booking not found." }, 404);

    const body = await c.req.json().catch(() => null);
    const schema = z.object({
      status: z.enum(STATUS_VALUES).optional(),
      note: z.string().trim().max(500).optional(),
      quotedPrice: z.number().int().min(0).optional().nullable(),
      finalPrice: z.number().int().min(0).optional().nullable(),
      advancePaid: z.number().int().min(0).optional(),
      estimatedReadyAt: z.string().trim().optional().nullable(),
      cancelReason: z.string().trim().optional().nullable(),
      technicianNotes: z.string().trim().optional().nullable(),
      devicePasswordNote: z.string().trim().optional().nullable(),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Invalid data" }, 400);
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const nextStatus = d.status ?? existing.status;

    await db
      .update(repairBookings)
      .set({
        status: nextStatus,
        quotedPrice: d.quotedPrice !== undefined ? d.quotedPrice : existing.quotedPrice,
        finalPrice: d.finalPrice !== undefined ? d.finalPrice : existing.finalPrice,
        advancePaid: d.advancePaid !== undefined ? d.advancePaid : existing.advancePaid,
        estimatedReadyAt:
          d.estimatedReadyAt !== undefined
            ? d.estimatedReadyAt
            : existing.estimatedReadyAt,
        deliveredAt:
          nextStatus === "delivered" && !existing.deliveredAt
            ? now
            : existing.deliveredAt,
        cancelReason:
          d.cancelReason !== undefined ? d.cancelReason : existing.cancelReason,
        technicianNotes:
          d.technicianNotes !== undefined
            ? d.technicianNotes
            : existing.technicianNotes,
        devicePasswordNote:
          d.devicePasswordNote !== undefined
            ? d.devicePasswordNote
            : existing.devicePasswordNote,
        updatedAt: now,
      })
      .where(eq(repairBookings.id, id));

    if (d.status && d.status !== existing.status) {
      await db.insert(repairStatusLog).values({
        id: crypto.randomUUID(),
        bookingId: id,
        status: d.status,
        note: d.note || null,
        createdAt: now,
      });
    }

    return c.json({ ok: true }, 200);
  } catch (err) {
    console.error("PUT /api/admin/repairs/:id error:", err);
    return c.json({ error: "Failed to update booking." }, 500);
  }
});
