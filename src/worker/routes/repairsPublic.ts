import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { createDb } from "../db";
import {
  customers,
  repairBookings,
  repairServices,
  repairStatusLog,
  settings,
} from "../db/schema";
import { loadPublicSiteConfig } from "../lib/publicConfig";
import type { Env } from "../types";

export const repairsPublicRouter = new Hono<{ Bindings: Env }>();

export interface RepairSlotsConfig {
  working_days: number[]; // 0 = Sun ... 6 = Sat
  slots: string[];
  max_per_slot: number;
}

export const DEFAULT_REPAIR_SLOTS: RepairSlotsConfig = {
  working_days: [1, 2, 3, 4, 5, 6],
  slots: [
    "10:00 AM - 12:00 PM",
    "12:00 PM - 02:00 PM",
    "02:00 PM - 04:00 PM",
    "04:00 PM - 06:00 PM",
    "06:00 PM - 08:00 PM",
  ],
  max_per_slot: 3,
};

// Simple in-memory rate limit per IP for POST /api/repairs
const repairRateMap = new Map<string, { count: number; resetAt: number }>();

function checkRepairRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = repairRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    repairRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 8) return false;
  entry.count += 1;
  return true;
}

async function getRepairSlotsConfig(d1: D1Database): Promise<RepairSlotsConfig> {
  const db = createDb(d1);
  const rows = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "repair_slots"))
    .limit(1);
  if (!rows[0]?.value) return DEFAULT_REPAIR_SLOTS;
  try {
    const parsed = JSON.parse(rows[0].value) as Partial<RepairSlotsConfig>;
    return {
      working_days: Array.isArray(parsed.working_days)
        ? parsed.working_days
        : DEFAULT_REPAIR_SLOTS.working_days,
      slots:
        Array.isArray(parsed.slots) && parsed.slots.length > 0
          ? parsed.slots
          : DEFAULT_REPAIR_SLOTS.slots,
      max_per_slot:
        typeof parsed.max_per_slot === "number" && parsed.max_per_slot > 0
          ? parsed.max_per_slot
          : DEFAULT_REPAIR_SLOTS.max_per_slot,
    };
  } catch {
    return DEFAULT_REPAIR_SLOTS;
  }
}

// 1. GET /api/public/repair/brands
repairsPublicRouter.get("/public/repair/brands", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const rows = await db
      .selectDistinct({ brand: repairServices.brand })
      .from(repairServices)
      .orderBy(asc(repairServices.brand));
    const brands = rows
      .map((r) => r.brand)
      .filter((b) => b && b.toLowerCase() !== "all brands");
    return c.json({ brands }, 200);
  } catch (err) {
    console.error("GET /api/public/repair/brands error:", err);
    return c.json({ error: "Failed to load brands." }, 500);
  }
});

// 2. GET /api/public/repair/models?brand=
repairsPublicRouter.get("/public/repair/models", async (c) => {
  try {
    const brand = c.req.query("brand")?.trim() ?? "";
    const db = createDb(c.env.DB);
    const rows = brand
      ? await db
          .selectDistinct({ model: repairServices.model })
          .from(repairServices)
          .where(eq(repairServices.brand, brand))
          .orderBy(asc(repairServices.model))
      : await db
          .selectDistinct({ model: repairServices.model })
          .from(repairServices)
          .orderBy(asc(repairServices.model));
    const models = rows
      .map((r) => r.model)
      .filter((m) => m && m.toLowerCase() !== "all models");
    return c.json({ models }, 200);
  } catch (err) {
    console.error("GET /api/public/repair/models error:", err);
    return c.json({ error: "Failed to load models." }, 500);
  }
});

// 3. GET /api/public/repair/issues?brand=&model=
repairsPublicRouter.get("/public/repair/issues", async (c) => {
  try {
    const brand = c.req.query("brand")?.trim() ?? "";
    const model = c.req.query("model")?.trim() ?? "";
    const db = createDb(c.env.DB);
    const allRows = await db.select().from(repairServices);

    const ALL_ISSUES = [
      "screen",
      "battery",
      "charging",
      "camera",
      "speaker",
      "water_damage",
      "software",
      "other",
    ] as const;

    const issues = ALL_ISSUES.map((issue) => {
      // Exact brand + model match
      const exact = allRows.find(
        (r) =>
          r.issue === issue &&
          r.brand.toLowerCase() === brand.toLowerCase() &&
          r.model.toLowerCase() === model.toLowerCase(),
      );
      if (exact) {
        return {
          issue,
          priceFrom: exact.priceFrom,
          priceTo: exact.priceTo,
          estTime: exact.estTime,
        };
      }
      // Brand-level fallback
      const byBrand = allRows.find(
        (r) =>
          r.issue === issue && r.brand.toLowerCase() === brand.toLowerCase(),
      );
      if (byBrand) {
        return {
          issue,
          priceFrom: byBrand.priceFrom,
          priceTo: byBrand.priceTo,
          estTime: byBrand.estTime,
        };
      }
      // Generic fallback
      const generic = allRows.find(
        (r) =>
          r.issue === issue && r.brand.toLowerCase() === "all brands",
      );
      if (generic) {
        return {
          issue,
          priceFrom: generic.priceFrom,
          priceTo: generic.priceTo,
          estTime: generic.estTime,
        };
      }
      return {
        issue,
        priceFrom: null,
        priceTo: null,
        estTime: "After inspection",
      };
    });

    return c.json({ issues }, 200);
  } catch (err) {
    console.error("GET /api/public/repair/issues error:", err);
    return c.json({ error: "Failed to load issues." }, 500);
  }
});

// 4. GET /api/public/repair/slots?date=YYYY-MM-DD
repairsPublicRouter.get("/public/repair/slots", async (c) => {
  try {
    const date = c.req.query("date")?.trim() ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return c.json({ error: "Invalid date format. Use YYYY-MM-DD." }, 400);
    }

    const cfg = await getRepairSlotsConfig(c.env.DB);
    const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (!cfg.working_days.includes(dayOfWeek)) {
      return c.json({ closed: true, slots: [] }, 200);
    }

    const db = createDb(c.env.DB);
    const bookingsOnDate = await db
      .select({
        slot: repairBookings.preferredSlot,
        status: repairBookings.status,
      })
      .from(repairBookings)
      .where(eq(repairBookings.preferredDate, date));

    const counts = new Map<string, number>();
    for (const b of bookingsOnDate) {
      if (b.status === "cancelled" || !b.slot) continue;
      counts.set(b.slot, (counts.get(b.slot) ?? 0) + 1);
    }

    const slots = cfg.slots.map((slot) => {
      const used = counts.get(slot) ?? 0;
      return {
        slot,
        available: used < cfg.max_per_slot,
        remaining: Math.max(0, cfg.max_per_slot - used),
      };
    });

    return c.json({ closed: false, slots }, 200);
  } catch (err) {
    console.error("GET /api/public/repair/slots error:", err);
    return c.json({ error: "Failed to load available slots." }, 500);
  }
});

const createRepairSchema = z.object({
  brand: z.string().trim().min(1, "Brand is required").max(80),
  model: z.string().trim().min(1, "Model is required").max(120),
  issue: z.enum([
    "screen",
    "battery",
    "charging",
    "camera",
    "speaker",
    "water_damage",
    "software",
    "other",
  ]),
  description: z.string().trim().max(1000).optional(),
  serviceType: z.enum(["walk_in", "pickup"]),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid date"),
  preferredSlot: z.string().trim().min(1, "Select a time slot").max(80),
  name: z.string().trim().min(2, "Name is required").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(100).optional(),
  pincode: z.string().trim().max(10).optional(),
  deviceColor: z.string().trim().max(60).optional(),
  /** Honeypot spam field — must remain empty */
  website: z.string().optional(),
});

// 5. POST /api/repairs
repairsPublicRouter.post("/repairs", async (c) => {
  try {
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    if (!checkRepairRateLimit(ip)) {
      return c.json(
        { error: "Too many booking requests. Please wait a minute." },
        429,
      );
    }

    const body = await c.req.json().catch(() => null);
    const parsed = createRepairSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking details." },
        400,
      );
    }

    const data = parsed.data;
    // Honeypot check
    if (data.website && data.website.trim().length > 0) {
      return c.json({ error: "Spam detected." }, 400);
    }

    const config = await loadPublicSiteConfig(c.env.DB);
    if (!config.features.enableRepairs) {
      return c.json({ error: "Repair bookings are currently disabled." }, 403);
    }
    if (data.serviceType === "pickup" && !config.features.enablePickup) {
      return c.json({ error: "Pickup service is currently disabled." }, 400);
    }
    if (data.serviceType === "pickup") {
      if (!data.address || data.address.trim().length < 5) {
        return c.json({ error: "Pickup address is required." }, 400);
      }
      if (!data.pincode || !/^\d{6}$/.test(data.pincode.trim())) {
        return c.json({ error: "Enter a valid 6-digit pincode for pickup." }, 400);
      }
    }

    const db = createDb(c.env.DB);
    const bizRows = await db
      .select()
      .from(settings)
      .where(eq(settings.key, "business"))
      .limit(1);
    let prefix = "RPR-";
    if (bizRows[0]?.value) {
      try {
        const biz = JSON.parse(bizRows[0].value) as { repair_prefix?: string };
        if (biz.repair_prefix?.trim()) prefix = biz.repair_prefix.trim();
      } catch {
        prefix = "RPR-";
      }
    }

    const now = new Date().toISOString();
    const bookingId = crypto.randomUUID();
    const bookingCode = `${prefix}${Date.now().toString().slice(-4)}${Math.floor(100 + Math.random() * 900)}`;

    const existingCust = await db
      .select()
      .from(customers)
      .where(eq(customers.phone, data.phone))
      .limit(1);
    const customerId = existingCust[0]?.id ?? crypto.randomUUID();

    if (existingCust[0]) {
      await db
        .update(customers)
        .set({
          name: data.name,
          address: data.address || existingCust[0].address,
          city: data.city || existingCust[0].city,
          pincode: data.pincode || existingCust[0].pincode,
        })
        .where(eq(customers.id, customerId));
    } else {
      await db.insert(customers).values({
        id: customerId,
        name: data.name,
        phone: data.phone,
        address: data.address || null,
        city: data.city || null,
        pincode: data.pincode || null,
        createdAt: now,
      });
    }

    const pickupAddressFull =
      data.serviceType === "pickup"
        ? [data.address, data.city, data.pincode].filter(Boolean).join(", ")
        : null;

    await db.insert(repairBookings).values({
      id: bookingId,
      bookingCode,
      customerId,
      brand: data.brand,
      model: data.model,
      issue: data.issue,
      description: data.description || null,
      serviceType: data.serviceType,
      preferredDate: data.preferredDate,
      preferredSlot: data.preferredSlot,
      status: "booked",
      pickupAddress: pickupAddressFull,
      deviceColor: data.deviceColor || null,
      advancePaid: 0,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(repairStatusLog).values({
      id: crypto.randomUUID(),
      bookingId,
      status: "booked",
      note: "Repair booking created online.",
      createdAt: now,
    });

    return c.json({ id: bookingId, bookingCode }, 201);
  } catch (err) {
    console.error("POST /api/repairs error:", err);
    return c.json({ error: "Failed to create repair booking." }, 500);
  }
});

// 6. GET /api/public/repairs/track?code=&phone= (NEVER returns technicianNotes or devicePasswordNote)
repairsPublicRouter.get("/public/repairs/track", async (c) => {
  try {
    const code = c.req.query("code")?.trim() ?? "";
    const phone = c.req.query("phone")?.trim() ?? "";
    if (!code || !phone) {
      return c.json({ error: "Booking code and phone number are required." }, 400);
    }

    const db = createDb(c.env.DB);
    const rows = await db
      .select()
      .from(repairBookings)
      .where(eq(repairBookings.bookingCode, code))
      .limit(1);
    const booking = rows[0];
    if (!booking) {
      return c.json({ error: "Booking not found." }, 404);
    }

    const custRows = await db
      .select({ name: customers.name, phone: customers.phone })
      .from(customers)
      .where(eq(customers.id, booking.customerId))
      .limit(1);
    const customer = custRows[0];
    if (!customer || customer.phone !== phone) {
      return c.json({ error: "Booking not found." }, 404);
    }

    const logs = await db
      .select()
      .from(repairStatusLog)
      .where(and(eq(repairStatusLog.bookingId, booking.id)))
      .orderBy(asc(repairStatusLog.createdAt));

    return c.json(
      {
        booking: {
          bookingCode: booking.bookingCode,
          brand: booking.brand,
          model: booking.model,
          issue: booking.issue,
          serviceType: booking.serviceType,
          preferredDate: booking.preferredDate,
          preferredSlot: booking.preferredSlot,
          status: booking.status,
          quotedPrice: booking.quotedPrice,
          finalPrice: booking.finalPrice,
          advancePaid: booking.advancePaid,
          estimatedReadyAt: booking.estimatedReadyAt,
          deliveredAt: booking.deliveredAt,
          createdAt: booking.createdAt,
          customerName: customer.name,
        },
        timeline: logs.map((l) => ({
          id: l.id,
          status: l.status,
          note: l.note,
          createdAt: l.createdAt,
        })),
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/public/repairs/track error:", err);
    return c.json({ error: "Failed to track booking." }, 500);
  }
});
